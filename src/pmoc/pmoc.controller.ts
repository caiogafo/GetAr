import { Controller, Get, Post, Body, Patch, Param, UseInterceptors, UploadedFiles, UploadedFile } from '@nestjs/common';
import { FilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { PmocService } from './pmoc.service';
import { ApiTags, ApiOperation, ApiConsumes } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - PMOC')
@Controller('mobile/pmoc')
export class PmocController {
  constructor(private readonly pmocService: PmocService) {}

  @Post('step1')
  @ApiOperation({ summary: 'Criar solicitação PMOC - Etapa 1' })
  async createStep1(@Body() body: any) {
    return this.pmocService.createInitial(body);
  }

  @Patch('step2/:id')
  @ApiOperation({ summary: 'Finalizar solicitação PMOC - Etapa 2' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('photos', 10))
  async finishStep2(@Param('id') id: string, @Body() body: any, @UploadedFiles() files: Array<Express.Multer.File>) {
    return this.pmocService.finishRequest(id, body.observations, files);
  }

  @Get('available')
  @ApiOperation({ summary: 'Mural de oportunidades PMOC disponíveis' })
  async getAvailable() {
    return this.pmocService.getAvailable();
  }

  @Post('offer')
  @ApiOperation({ summary: 'Técnico envia proposta para PMOC' })
  async makeOffer(@Body() body: any) {
    return this.pmocService.makeOffer(body);
  }

  @Get(':id/offers')
  @ApiOperation({ summary: 'Cliente vê propostas para seu PMOC' })
  async getOffers(@Param('id') id: string) {
    return this.pmocService.getOffers(id);
  }

  @Patch('accept/:offerId')
  @ApiOperation({ summary: 'Cliente aceita proposta PMOC' })
  async acceptOffer(@Param('offerId') offerId: string) {
    return this.pmocService.acceptOffer(offerId);
  }

  @Patch('sign/:id')
  @ApiOperation({ summary: 'Assinatura Digital do Contrato' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('signature'))
  async signContract(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    return this.pmocService.signContract(id, file);
  }
}