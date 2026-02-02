import { Controller, Get, Post, Body, Patch, Param, Query, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ServiceRequestService } from './service-request.service';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - SERVIÇOS')
@Controller('mobile/services')
export class ServiceRequestController {
  constructor(private readonly serviceRequestService: ServiceRequestService) {}

  @Post('request')
  @ApiOperation({ summary: 'Criar novo pedido de serviço' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('photos', 10)) // Aceita até 10 fotos
  async create(@Body() body: any, @UploadedFiles() files: Array<Express.Multer.File>) {
    return this.serviceRequestService.create(body, files);
  }

  @Get()
  @ApiOperation({ summary: 'Listar serviços do usuário' })
  async findAll(@Query('userId') userId: string) {
    return this.serviceRequestService.findAllByUser(userId);
  }

  @Get('average-price')
  @ApiOperation({
    summary:
      'Média de preço do tipo de serviço na região (hint "R$ 125,00" na tela de orçamento do técnico)',
  })
  async getAveragePrice(
    @Query('type') type: string,
    @Query('city') city?: string,
    @Query('state') state?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('limit') limit?: string,
  ) {
    const opts: any = { type };
    if (city) opts.city = city;
    if (state) opts.state = state;
    if (lat != null && lng != null && radiusKm != null) {
      opts.lat = Number(lat);
      opts.lng = Number(lng);
      opts.radiusKm = Number(radiusKm);
    }
    if (limit) opts.limit = parseInt(limit, 10);
    return this.serviceRequestService.getAveragePrice(opts);
  }

  @Get(':id/receipt')
  @ApiOperation({
    summary: 'Dados para "Detalhes do atendimento" e "Gerar recibo" (número, endereço, telefone, forma de pagamento, documentos)',
  })
  async getReceipt(@Param('id') id: string) {
    return this.serviceRequestService.getReceipt(id);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Detalhes de um serviço. Use ?technicianId=xxx para técnico: endereço mascarado até aprovação.',
  })
  async findOne(@Param('id') id: string, @Query('technicianId') technicianId?: string) {
    return this.serviceRequestService.findOne(id, technicianId);
  }

  @Get(':serviceId/offers')
  @ApiOperation({ summary: 'Listar orçamentos de um serviço' })
  async findOffers(@Param('serviceId') serviceId: string) {
    return this.serviceRequestService.findOffers(serviceId);
  }

  @Post(':serviceId/offer')
  @ApiOperation({ summary: 'Técnico envia orçamento (bid) para o serviço' })
  async createOffer(
    @Param('serviceId') serviceId: string,
    @Body() body: { technicianId: string; value: number; comment?: string },
  ) {
    return this.serviceRequestService.createOffer(serviceId, body);
  }

  @Patch('accept/:offerId')
  @ApiOperation({ summary: 'Aceitar orçamento (cliente)' })
  async acceptOffer(@Param('offerId') offerId: string) {
    return this.serviceRequestService.acceptOffer(offerId);
  }

  @Patch('offers/:offerId/cancel')
  @ApiOperation({ summary: 'Técnico cancela/retira o orçamento (antes do cliente aceitar)' })
  async cancelOffer(
    @Param('offerId') offerId: string,
    @Body() body: { technicianId: string },
  ) {
    return this.serviceRequestService.cancelOffer(offerId, body.technicianId);
  }

  @Patch('cancel/:id')
  @ApiOperation({
    summary: 'Cancelar serviço (técnico/cliente). Body: cancellationReason, cancelledBy (TECNICO|CLIENTE)',
  })
  async cancel(
    @Param('id') id: string,
    @Body() body?: { cancellationReason?: string; cancelledBy?: 'TECNICO' | 'CLIENTE' },
  ) {
    return this.serviceRequestService.cancel(id, body);
  }

  @Patch('arrive/:id')
  @ApiOperation({ summary: 'Confirmar chegada do técnico' })
  async confirmArrival(@Param('id') id: string, @Body() body: { biometricValidated: boolean }) {
    return this.serviceRequestService.confirmArrival(id, body.biometricValidated);
  }

  @Patch('complete/:id')
  @ApiOperation({
    summary: 'Finalizar serviço. Body opcional: finalAmount, additionalServiceDescription',
  })
  async complete(
    @Param('id') id: string,
    @Body() body?: { finalAmount?: number; additionalServiceDescription?: string },
  ) {
    return this.serviceRequestService.complete(id, body);
  }

  @Post('rate')
  @ApiOperation({ summary: 'Avaliar um serviço realizado' })
  async rate(@Body() body: any) {
    return this.serviceRequestService.rate(body);
  }
}