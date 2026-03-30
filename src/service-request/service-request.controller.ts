import { Controller, Get, Post, Body, Patch, Param, Query, UseGuards, Req, Header } from '@nestjs/common';
import { StreamableFile } from '@nestjs/common';
import { ServiceRequestService } from './service-request.service';
import { ApiTags, ApiOperation, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { Request } from 'express';

@ApiTags('📱 MOBILE - SERVIÇOS')
@Controller('mobile/services')
export class ServiceRequestController {
  constructor(private readonly serviceRequestService: ServiceRequestService) {}

  @Get('service-types')
  @ApiOperation({
    summary: 'Listar tipos de serviço padronizados (tabela GetAR)',
    description: 'Usado no fluxo On Demand para exibir serviços com valor base fixo.',
  })
  async getServiceTypes() {
    return this.serviceRequestService.getServiceTypes();
  }

  @Get('available')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Pedidos On Demand disponíveis para o técnico',
    description: 'Lista solicitações com status "Disponível", com valor estimado (base + deslocamento) para o técnico. Opcional: lat, lng, radiusKm.',
  })
  async findAvailable(
    @Req() req: Request,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
  ) {
    const technicianId = (req as any).user?.id;
    const opts: any = { technicianId };
    if (lat != null) opts.lat = Number(lat);
    if (lng != null) opts.lng = Number(lng);
    if (radiusKm != null) opts.radiusKm = Number(radiusKm);
    return this.serviceRequestService.findAvailableForTechnician(opts);
  }

  @Post('request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Criar novo pedido de serviço',
    description: 'Suporta fluxo On Demand (flow: "on_demand", clientId + serviceTypeId) ou Agendamento (clientId + type, orçamentos).',
  })
  @ApiBody({
    description: 'On Demand: flow, clientId, serviceTypeId. Agendamento: clientId, type. Opcional: photoUrls, description, scheduledDate, period, startTime, biddingEndsAt, radiusKm.',
    schema: {
      type: 'object',
      properties: {
        flow: { type: 'string', enum: ['on_demand', 'scheduled'] },
        clientId: { type: 'string' },
        serviceTypeId: { type: 'string', description: 'Obrigatório se flow=on_demand' },
        addressId: { type: 'string', description: 'UUID do endereço do atendimento (opcional). Se enviado, lista e detalhe do técnico mostram esse endereço.' },
        type: { type: 'string', description: 'Obrigatório se flow=scheduled' },
        description: { type: 'string' },
        scheduledDate: { type: 'string', format: 'date-time' },
        period: { type: 'string' },
        startTime: { type: 'string' },
        biddingEndsAt: { type: 'string', format: 'date-time' },
        radiusKm: { type: 'number', description: 'Raio (km) para notificar técnicos no On Demand' },
        photoUrls: { type: 'array', items: { type: 'string' }, maxItems: 10 },
      },
    },
  })
  async create(@Body() body: any, @Req() req: Request) {
    const clientId = (req as any).user?.id;
    return this.serviceRequestService.create({ ...body, clientId });
  }

  @Patch('request/:id/accept')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Técnico aceita pedido On Demand',
    description: 'Aceita uma solicitação com status "Disponível". Calcula deslocamento e notifica o cliente.',
  })
  async acceptRequest(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const technicianId = (req as any).user?.id;
    return this.serviceRequestService.acceptRequest(id, technicianId);
  }

  @Get('technician/:technicianId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Listar pedidos aceitos pelo técnico (meus atendimentos)',
    description: 'Usa o ID do JWT quando disponível; lista serviços em que o técnico já está vinculado.',
  })
  async findAllByTechnician(@Param('technicianId') technicianId: string, @Req() req: Request) {
    const tokenId = (req as any).user?.id;
    return this.serviceRequestService.findAllByTechnician(tokenId || technicianId);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Listar serviços do cliente (meus pedidos)',
    description: 'Usa sempre o ID do JWT. O parâmetro ?userId=xxx é aceito como fallback mas o JWT tem prioridade.',
  })
  async findAll(@Query('userId') userId: string, @Req() req: Request) {
    const tokenUserId = (req as any).user?.id;
    return this.serviceRequestService.findAllByUser(tokenUserId || userId);
  }

  @Get('average-price')
  @ApiOperation({
    summary: 'Média de preço do tipo de serviço na região (alias: use /price-average)',
    description:
      'Parâmetro obrigatório `type`. Opcional: cidade/estado ou bloco geográfico `lat`+`lng`+`radiusKm` e `limit` de amostras.',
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

  @Get('price-average')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Média de preço por região (Android). Params: type, lat, lng, radiusKm',
    description:
      'Resposta padronizada `{ average, sampleSize, serviceType }`. Raio padrão 30 km se lat/lng informados.',
  })
  async getPriceAverage(
    @Query('type') type: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
  ) {
    const opts: any = { type };
    if (lat != null && lng != null) {
      opts.lat = Number(lat);
      opts.lng = Number(lng);
      opts.radiusKm = radiusKm != null ? Number(radiusKm) : 30;
    }
    const result = await this.serviceRequestService.getAveragePrice(opts);
    return {
      average: result.averagePrice ?? 0,
      sampleSize: result.count,
      serviceType: type,
    };
  }

  @Get(':id/receipt/pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'attachment; filename="recibo.pdf"')
  @ApiOperation({
    summary: 'Gerar recibo em PDF (botão "Gerar recibo" no app)',
    description: 'Retorna o PDF para download. Só disponível para serviços com status Concluído.',
  })
  async getReceiptPdf(@Param('id') id: string): Promise<StreamableFile> {
    const buffer = await this.serviceRequestService.getReceiptPdf(id);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: 'attachment; filename="recibo.pdf"',
    });
  }

  @Get(':id/receipt')
  @ApiOperation({
    summary: 'Dados para "Detalhes do atendimento" e "Gerar recibo" (número, endereço, telefone, forma de pagamento, documentos)',
    description: 'JSON com todos os campos para montar a tela de recibo e conferência antes do PDF.',
  })
  async getReceipt(@Param('id') id: string) {
    return this.serviceRequestService.getReceipt(id);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Detalhes de um serviço. Use ?technicianId=xxx para técnico: endereço mascarado até aprovação.',
    description:
      'Inclui status, ofertas, participantes e regras de privacidade de endereço para técnico em determinados status.',
  })
  async findOne(@Param('id') id: string, @Query('technicianId') technicianId?: string) {
    return this.serviceRequestService.findOne(id, technicianId);
  }

  @Get(':serviceId/offers')
  @ApiOperation({
    summary: 'Listar orçamentos de um serviço',
    description: 'Todas as propostas (bids) de técnicos para o serviço agendado/on demand.',
  })
  async findOffers(@Param('serviceId') serviceId: string) {
    return this.serviceRequestService.findOffers(serviceId);
  }

  @Post(':serviceId/offer')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Técnico envia orçamento (bid) para o serviço',
    description: 'Body: `value`, opcional `comment`. O técnico é obtido do JWT (`technicianId` no body pode ser sobrescrito).',
  })
  async createOffer(
    @Param('serviceId') serviceId: string,
    @Body() body: { technicianId: string; value: number; comment?: string },
    @Req() req: Request,
  ) {
    const technicianId = (req as any).user?.id;
    return this.serviceRequestService.createOffer(serviceId, { ...body, technicianId });
  }

  @Patch('accept/:offerId')
  @ApiOperation({
    summary: 'Aceitar orçamento (cliente)',
    description: 'Cliente escolhe um bid; os demais são invalidados e o serviço avança no fluxo (agendamento/pagamento).',
  })
  async acceptOffer(@Param('offerId') offerId: string) {
    return this.serviceRequestService.acceptOffer(offerId);
  }

  @Patch('offers/:offerId/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Técnico cancela/retira o orçamento (antes do cliente aceitar)',
    description: 'Somente o técnico dono do bid pode cancelar enquanto o cliente não aceitou.',
  })
  async cancelOffer(
    @Param('offerId') offerId: string,
    @Req() req: Request,
  ) {
    const technicianId = (req as any).user?.id;
    return this.serviceRequestService.cancelOffer(offerId, technicianId);
  }

  @Patch('cancel/:id')
  @ApiOperation({
    summary: 'Cancelar serviço (técnico/cliente). Body: cancellationReason, cancelledBy (TECNICO|CLIENTE)',
    description: 'Registra motivo e quem cancelou para métricas e possível reembolso conforme política.',
  })
  async cancel(
    @Param('id') id: string,
    @Body() body?: { cancellationReason?: string; cancelledBy?: 'TECNICO' | 'CLIENTE' },
  ) {
    return this.serviceRequestService.cancel(id, body);
  }

  @Patch('arrive/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Confirmar chegada do técnico',
    description:
      'Técnico confirma chegada no local do serviço. Requer biometria validada e opcionalmente valida localização (deve estar dentro de 100m do endereço do cliente).',
  })
  async confirmArrival(
    @Param('id') id: string,
    @Body() body: { biometricValidated: boolean; latitude?: number; longitude?: number; technicianId?: string },
    @Req() req: Request,
  ) {
    const technicianId = (req as any).user?.id;
    return this.serviceRequestService.confirmArrival(id, { ...body, technicianId });
  }

  @Patch(':id/confirm-arrival')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cliente confirma chegada do técnico',
    description:
      'Cliente confirma que o técnico chegou no local. Requer biometria validada e opcionalmente valida localização (deve estar dentro de 100m do endereço cadastrado).',
  })
  async confirmArrivalClient(
    @Param('id') id: string,
    @Body() body: { biometricValidated: boolean; latitude?: number; longitude?: number; clientId?: string },
    @Req() req: Request,
  ) {
    const clientId = (req as any).user?.id;
    return this.serviceRequestService.confirmArrivalClient(id, { ...body, clientId });
  }

  @Patch('complete/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Finalizar serviço. Body opcional: finalAmount, additionalServiceDescription',
    description:
      'Finaliza um serviço em andamento. Se finalAmount não for fornecido, usa o valor do orçamento aceito. Valida que o serviço está "Em Andamento" e que o técnico é o responsável.',
  })
  async complete(
    @Param('id') id: string,
    @Body() body: { finalAmount?: number; additionalServiceDescription?: string; technicianId?: string },
    @Req() req: Request,
  ) {
    const technicianId = (req as any).user?.id;
    return this.serviceRequestService.complete(id, { ...body, technicianId });
  }

  @Post('rate')
  @ApiOperation({
    summary: 'Avaliar um serviço realizado',
    description:
      'Avalia um serviço concluído. Aceita tags como array de strings ou string separada por vírgula. Atualiza automaticamente a média de estrelas do técnico.',
  })
  async rate(@Body() body: any) {
    return this.serviceRequestService.rate(body);
  }
}