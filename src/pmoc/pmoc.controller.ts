import { Controller, Get, Post, Body, Patch, Param, UseInterceptors, UploadedFiles, UploadedFile, UseFilters, Delete, UseGuards, Req } from '@nestjs/common';
import { FilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { PmocService } from './pmoc.service';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { multerOptions, multerOptionsMultiple } from '../config/multer';
import { MulterExceptionFilter } from '../common/filters/multer-exception.filter';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { Request } from 'express';
import { getPublicBaseUrl } from '../common/url.util';

@ApiTags('📱 MOBILE - PMOC')
@Controller('mobile/pmoc')
export class PmocController {
  constructor(private readonly pmocService: PmocService) {}

  @Post('step1')
  @ApiOperation({
    summary: 'Criar solicitação PMOC - Etapa 1',
    description:
      'Abre o contrato PMOC com dados iniciais (cliente, equipamentos, endereço, etc.). O fluxo continua em `PATCH step2/:id` com fotos e observações.',
  })
  async createStep1(@Body() body: any) {
    return this.pmocService.createInitial(body);
  }

  @Patch('step2/:id')
  @ApiOperation({
    summary: 'Finalizar solicitação PMOC - Etapa 2 (multipart: observations + photos)',
    description:
      'Até 10 fotos no campo `photos`. Texto em `observations`. Após isso o PMOC pode aparecer no mural para técnicos.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        observations: { type: 'string', description: 'Texto em text/plain' },
        photos: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: 10, description: 'Até 10 imagens (jpeg, png, webp, gif)' },
      },
    },
  })
  @UseFilters(MulterExceptionFilter)
  @UseInterceptors(FilesInterceptor('photos', 10, multerOptionsMultiple))
  async finishStep2(
    @Param('id') id: string,
    @Body() body: any,
    @UploadedFiles() files?: Array<Express.Multer.File>,
    @Req() req?: Request,
  ) {
    const observations = typeof body?.observations === 'string' ? body.observations : (Array.isArray(body?.observations) ? body.observations?.[0] : '') ?? '';
    const baseUrl = getPublicBaseUrl(req);
    return this.pmocService.finishRequest(id, observations, files ?? [], baseUrl);
  }

  @Get('available')
  @ApiOperation({
    summary: 'Mural de oportunidades PMOC disponíveis',
    description: 'Lista PMOCs abertos para técnicos enviarem propostas (antes da aceitação pelo cliente).',
  })
  async getAvailable(@Req() req?: Request) {
    const baseUrl = getPublicBaseUrl(req);
    return this.pmocService.getAvailable(baseUrl);
  }

  @Post('offer')
  @ApiOperation({
    summary: 'Técnico envia proposta para PMOC (legado — use /:id/offer)',
    description: 'Mantido por compatibilidade. Preferir `POST /mobile/pmoc/:id/offer` com ID no path.',
  })
  async makeOffer(@Body() body: any) {
    return this.pmocService.makeOffer(body);
  }

  @Post(':id/offer')
  @ApiOperation({
    summary: 'Técnico envia proposta para PMOC (pmocId via path)',
    description: 'Envia valores e condições da proposta. Body conforme serviço (valor, prazo, observações).',
  })
  async makeOfferById(@Param('id') id: string, @Body() body: any) {
    return this.pmocService.makeOfferById(id, body);
  }

  @Get(':id/offers')
  @ApiOperation({
    summary: 'Cliente vê propostas para seu PMOC',
    description: 'Lista todas as ofertas recebidas para o contrato `:id` antes de aceitar uma.',
  })
  async getOffers(@Param('id') id: string) {
    return this.pmocService.getOffers(id);
  }

  @Patch('accept/:offerId')
  @ApiOperation({
    summary: 'Cliente aceita proposta PMOC',
    description: 'Aceita uma oferta específica; demais ficam inválidas e o fluxo segue para pagamento/assinatura.',
  })
  async acceptOffer(@Param('offerId') offerId: string) {
    return this.pmocService.acceptOffer(offerId);
  }

  @Patch('sign/:id')
  @ApiOperation({
    summary: 'Assinatura Digital do Contrato',
    description: 'Upload multipart com campo `signature` (imagem da assinatura). Formaliza o contrato PMOC.',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('signature', multerOptions))
  async signContract(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    return this.pmocService.signContract(id, file);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cancelar PMOC',
    description: 'Cancela a solicitação PMOC. Compatível com o contrato esperado pelo app: DELETE /mobile/pmoc/:id',
  })
  async cancelPmoc(@Param('id') id: string, @Req() req: Request) {
    const userId = (req as any).user?.id;
    return this.pmocService.cancelPmoc(id, userId);
  }
}