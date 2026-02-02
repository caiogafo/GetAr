import { Injectable, InternalServerErrorException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class ServiceRequestService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService, // Injeção do serviço de notificação
  ) {}

  // 1. Criar Solicitação
  async create(data: any, files: Array<Express.Multer.File>) {
    const { clientId, type, description, scheduledDate, period, startTime, biddingEndsAt } = data;

    try {
      // Lógica da Foto (S3 ou Local)
      let photoData = [];
      if (files && files.length > 0) {
        photoData = files.map((file: any) => ({
          url: file.location || file.filename,
        }));
      }

      // Prazo para orçamentos: se não informado, padrão 24h
      const endsAt = biddingEndsAt
        ? new Date(biddingEndsAt)
        : new Date(Date.now() + 24 * 60 * 60 * 1000);

      const service = await this.prisma.serviceRequest.create({
        data: {
          clientId,
          type,
          description,
          scheduledDate: scheduledDate ? new Date(scheduledDate) : null,
          period,
          startTime,
          status: 'Pendente',
          biddingEndsAt: endsAt,
          photos: {
            create: photoData,
          },
        },
      });

      return { message: 'Serviço solicitado com sucesso!', service };
    } catch (error) {
      console.error(error);
      throw new InternalServerErrorException('Erro ao solicitar serviço.');
    }
  }

  // 2. Histórico: Meus Serviços
  async findAllByUser(userId: string) {
    if (!userId) throw new BadRequestException('UserId obrigatório');

    try {
      return await this.prisma.serviceRequest.findMany({
        where: { clientId: userId },
        include: {
          technician: { select: { name: true, photo: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar serviços.');
    }
  }

  // 3. Detalhes do Serviço (technicianId opcional: se passado e técnico não for o escolhido, endereço vem mascarado)
  async findOne(id: string, technicianId?: string) {
    try {
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id },
        include: {
          client: {
            select: {
              id: true,
              name: true,
              photo: true,
              phone: true,
              address: true,
              number: true,
              complement: true,
              neighborhood: true,
              city: true,
              state: true,
              latitude: true,
              longitude: true,
            },
          },
          technician: true,
          photos: true,
          payment: true,
          offers: {
            include: { technician: true },
          },
        },
      });
      if (!service) throw new NotFoundException('Serviço não encontrado');

      const isAssignedTechnician = technicianId && service.technicianId === technicianId;
      const shouldMaskAddress = technicianId != null && !isAssignedTechnician;

      if (shouldMaskAddress && service.client) {
        const c = service.client as any;
        const addressSummary = [c.complement || '', c.neighborhood || '', c.city || '', c.state || '']
          .filter(Boolean)
          .join(' - ') || `${c.neighborhood || ''}, ${c.city || ''}, ${c.state || ''}`.replace(/^,\s*/, '');
        return {
          ...service,
          client: {
            ...service.client,
            address: '(você verá completo após aprovação do orçamento)',
            number: '',
            addressMasked: true,
            addressSummary: addressSummary.trim() || `${c.neighborhood || ''}, ${c.city || ''}, ${c.state || ''}`.trim(),
          },
        };
      }
      return service;
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar detalhes.');
    }
  }

  // 4. Listar Ofertas
  async findOffers(serviceId: string) {
    try {
      return await this.prisma.serviceOffer.findMany({
        where: { serviceRequestId: serviceId },
        include: { technician: true },
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar ofertas.');
    }
  }

  // 4b. Técnico envia orçamento (bid)
  async createOffer(serviceId: string, data: { technicianId: string; value: number; comment?: string }) {
    const { technicianId, value, comment } = data;
    const service = await this.prisma.serviceRequest.findUnique({
      where: { id: serviceId },
      include: { offers: { where: { technicianId } } },
    });
    if (!service) throw new NotFoundException('Serviço não encontrado.');
    if (service.technicianId != null)
      throw new BadRequestException('Este serviço já possui técnico definido.');
    if (service.status !== 'Aguardando Orçamentos' && service.status !== 'Pendente')
      throw new BadRequestException('Este serviço não está mais aceitando orçamentos.');
    if (service.biddingEndsAt && service.biddingEndsAt < new Date())
      throw new BadRequestException('O prazo para enviar orçamento expirou.');
    if (service.offers.length > 0)
      throw new BadRequestException('Você já enviou um orçamento para este serviço.');

    // Cliente tem até 24h para avaliar o orçamento (configurável)
    const offerValidUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const offer = await this.prisma.serviceOffer.create({
      data: {
        serviceRequestId: serviceId,
        technicianId,
        value,
        comment: comment ?? null,
        status: 'Pendente',
        offerValidUntil,
      },
      include: { technician: true },
    });
    return { message: 'Orçamento enviado com sucesso!', offer };
  }

  // 4c. Técnico cancela/retira o orçamento (antes do cliente aceitar)
  async cancelOffer(offerId: string, technicianId: string) {
    const offer = await this.prisma.serviceOffer.findUnique({
      where: { id: offerId },
      include: { serviceRequest: true },
    });
    if (!offer) throw new NotFoundException('Orçamento não encontrado.');
    if (offer.technicianId !== technicianId)
      throw new BadRequestException('Você não pode cancelar este orçamento.');
    if (offer.status !== 'Pendente')
      throw new BadRequestException('Só é possível cancelar orçamentos pendentes.');

    await this.prisma.serviceOffer.update({
      where: { id: offerId },
      data: { status: 'Cancelado' },
    });
    return { message: 'Orçamento cancelado.' };
  }

  // Média de preço para o tipo de serviço na região (hint "R$ 125,00" na tela de orçamento)
  async getAveragePrice(options: {
    type: string;
    city?: string;
    state?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
    limit?: number;
  }) {
    const { type, city, state, lat, lng, radiusKm, limit = 100 } = options;

    const where: any = {
      status: 'Concluído',
      type,
      price: { not: null, gt: 0 },
    };
    if (city || state) {
      where.client = {};
      if (city) where.client.city = city;
      if (state) where.client.state = state;
    }

    let services = await this.prisma.serviceRequest.findMany({
      where,
      include: {
        client: { select: { latitude: true, longitude: true, city: true, state: true } },
      },
      orderBy: { finishedAt: 'desc' },
      take: limit * 2,
    });

    if (lat != null && lng != null && radiusKm != null) {
      const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
      };
      services = services.filter((s) => {
        const clat = s.client?.latitude;
        const clng = s.client?.longitude;
        if (clat == null || clng == null) return false;
        return haversine(lat, lng, clat, clng) <= radiusKm;
      });
    }

    const slice = services.slice(0, limit);
    const count = slice.length;
    const averagePrice =
      count > 0 ? slice.reduce((sum, s) => sum + (s.price ?? 0), 0) / count : null;
    return {
      averagePrice: averagePrice != null ? Math.round(averagePrice * 100) / 100 : null,
      count,
      message:
        averagePrice != null
          ? `Baseado nos últimos ${count} serviços na sua região, a média de preço para esse serviço é: R$ ${averagePrice.toFixed(2).replace('.', ',')}`
          : null,
    };
  }

  // 5. Aceitar Oferta
  async acceptOffer(offerId: string) {
    try {
      const selectedOffer = await this.prisma.serviceOffer.findUnique({ where: { id: offerId } });
      if (!selectedOffer) throw new NotFoundException('Oferta não encontrada.');

      const serviceId = selectedOffer.serviceRequestId;

      // Atualiza o serviço
      const updatedService = await this.prisma.serviceRequest.update({
        where: { id: serviceId },
        data: {
          technicianId: selectedOffer.technicianId,
          price: selectedOffer.value,
          status: 'Aceito',
        },
        include: { client: true },
      });

      // Rejeita as outras ofertas
      await this.prisma.serviceOffer.updateMany({
        where: { serviceRequestId: serviceId, NOT: { id: offerId } },
        data: { status: 'Rejeitado' },
      });

      // Aceita a oferta escolhida
      await this.prisma.serviceOffer.update({
        where: { id: offerId },
        data: { status: 'Aceito' },
      });

      // Envia Push
      if (updatedService.client?.deviceToken) {
        await this.notificationService.sendPush(
          updatedService.client.deviceToken,
          'Técnico Confirmado! 🛠️',
          'O técnico foi agendado. Aguarde a chegada.',
        );
      }

      return { message: 'Orçamento aceito com sucesso!' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao aceitar oferta.');
    }
  }

  // 6. Cancelar Serviço (técnico ou cliente) – com motivo para "Conte-nos o motivo do cancelamento"
  async cancel(
    id: string,
    data?: { cancellationReason?: string; cancelledBy?: 'TECNICO' | 'CLIENTE' },
  ) {
    try {
      await this.prisma.serviceRequest.update({
        where: { id },
        data: {
          status: 'Cancelado',
          cancelledAt: new Date(),
          cancellationReason: data?.cancellationReason ?? null,
          cancelledBy: data?.cancelledBy ?? null,
        },
      });
      return { message: 'Serviço cancelado.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao cancelar.');
    }
  }

  // 7. Técnico Chegou
  async confirmArrival(id: string, biometricValidated: boolean) {
    try {
      if (!biometricValidated) throw new BadRequestException('Biometria falhou.');

      await this.prisma.serviceRequest.update({
        where: { id },
        data: { status: 'Em Andamento' },
      });
      return { message: 'Chegada confirmada. Serviço iniciado.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao confirmar chegada.');
    }
  }

  // Detalhes do atendimento / Gerar recibo – dados completos (número, endereço, telefone, forma de pagamento, documentos)
  async getReceipt(id: string) {
    const service = await this.prisma.serviceRequest.findUnique({
      where: { id },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            photo: true,
            phone: true,
            address: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
        technician: {
          select: {
            id: true,
            name: true,
            photo: true,
          },
        },
        payment: true,
        offers: {
          where: { status: 'Aceito' },
          take: 1,
          select: { comment: true },
        },
      },
    });
    if (!service) throw new NotFoundException('Serviço não encontrado.');

    const acceptedOffer = service.offers[0];
    const addressLine = [
      service.client?.address,
      service.client?.number,
      service.client?.complement,
      [service.client?.neighborhood, service.client?.city, service.client?.state].filter(Boolean).join(', '),
    ]
      .filter(Boolean)
      .join(', ');

    return {
      serviceNumber: service.id,
      serviceNumberFormatted: service.invoiceNumber ?? service.id.slice(0, 11).padStart(11, '0'),
      type: service.type,
      description: service.description,
      scheduledDate: service.scheduledDate,
      period: service.period,
      startTime: service.startTime,
      price: service.price,
      additionalServiceDescription: service.additionalServiceDescription,
      technicianComment: acceptedOffer?.comment,
      finishedAt: service.finishedAt,
      client: service.client
        ? {
            ...service.client,
            addressLine,
            phone: service.client.phone,
          }
        : null,
      technician: service.technician,
      payment: service.payment
        ? {
            ...service.payment,
            paymentMethod: service.payment.paymentMethod ?? 'Não informado',
          }
        : null,
      documents: service.invoiceNumber || service.invoiceUrl
        ? [{ type: 'NF', number: service.invoiceNumber ?? '-', url: service.invoiceUrl }]
        : [],
      invoiceNumber: service.invoiceNumber,
      invoiceUrl: service.invoiceUrl,
    };
  }

  // 8. Finalizar Serviço (com valor final e serviço adicional – "Confirmar valor do serviço")
  async complete(
    id: string,
    data?: { finalAmount?: number; additionalServiceDescription?: string },
  ) {
    try {
      const updateData: any = { status: 'Concluído', finishedAt: new Date() };
      if (data?.finalAmount != null) updateData.price = data.finalAmount;
      if (data?.additionalServiceDescription != null)
        updateData.additionalServiceDescription = data.additionalServiceDescription;

      await this.prisma.serviceRequest.update({
        where: { id },
        data: updateData,
      });
      return { message: 'Serviço finalizado com sucesso.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao finalizar.');
    }
  }

  // 9. Avaliar
  async rate(data: any) {
    try {
      await this.prisma.rating.create({
        data: {
          serviceId: data.serviceId,
          stars: data.stars,
          comment: data.comment,
          clientId: data.clientId,
          technicianId: data.technicianId,
        },
      });
      return { message: 'Avaliação enviada!' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao avaliar.');
    }
  }
}