import { Injectable, InternalServerErrorException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificationService } from '../notification/notification.service';
import * as PDFDocument from 'pdfkit';
import { presignIfS3Url } from '../config/s3-presign';

@Injectable()
export class ServiceRequestService {
  constructor(
    private prisma: PrismaService,
    private notificationService: NotificationService, // Injeção do serviço de notificação
  ) {}

  /** Multipart às vezes envia campos como array (ex.: clientId = ['uuid']); normaliza para valor único. */
  private pick(value: any): string | null | undefined {
    if (value == null) return value;
    const v = Array.isArray(value) ? value[0] : value;
    return typeof v === 'string' ? v.trim() : v;
  }

  /** Lista tipos de serviço padronizados (tabela GetAR) para fluxo On Demand. */
  async getServiceTypes() {
    return this.prisma.serviceType.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Técnicos com GPS dentro do raio (km). Usado para push ao criar pedido On Demand. */
  private async getTechniciansNearby(clientLat: number, clientLng: number, radiusKm: number) {
    const technicians = await this.prisma.user.findMany({
      where: {
        role: 'TECNICO',
        isActive: true,
        documentStatus: 'APPROVED',
        latitude: { not: null },
        longitude: { not: null },
        deviceToken: { not: null },
      },
      select: { id: true, latitude: true, longitude: true, deviceToken: true },
    });
    const inRadius = technicians.filter((t) => {
      const dist = this.haversineKm(clientLat, clientLng, t.latitude!, t.longitude!);
      return dist <= radiusKm;
    });
    return inRadius;
  }

  // 1. Criar Solicitação — suporta fluxo On Demand (tipo Uber) ou Agendamento (orçamentos)
  /** Monta addressSummary e address (linha única) a partir de objeto com street, number, complement?, neighborhood, city, state. */
  private buildAddressDisplay(obj: { street?: string; number?: string; complement?: string | null; neighborhood?: string; city?: string; state?: string }) {
    const street = obj.street ?? '';
    const number = obj.number ?? '';
    const complement = obj.complement?.trim() || '';
    const neighborhood = obj.neighborhood ?? '';
    const city = obj.city ?? '';
    const state = obj.state ?? '';
    const line1 = [street, number].filter(Boolean).join(', ');
    const line2 = [neighborhood, city, state].filter(Boolean).join(', ');
    const address = [line1, complement, line2].filter(Boolean).join(' - ').trim();
    return { addressSummary: address || `${neighborhood}, ${city}, ${state}`.replace(/^,\s*/, ''), address };
  }

  async create(data: any) {
    const clientId = this.pick(data.clientId);
    const addressId = this.pick(data.addressId);
    const flow = this.pick(data.flow) || 'scheduled';
    const serviceTypeId = this.pick(data.serviceTypeId);
    const type = this.pick(data.type);
    const description = this.pick(data.description);
    const scheduledDate = this.pick(data.scheduledDate);
    const period = this.pick(data.period);
    const startTime = this.pick(data.startTime);
    const biddingEndsAt = this.pick(data.biddingEndsAt);

    if (addressId) {
      const addr = await this.prisma.address.findFirst({ where: { id: addressId, userId: clientId } });
      if (!addr) throw new BadRequestException('Endereço não encontrado ou não pertence ao cliente.');
    }

    // --- Fluxo On Demand: valor já definido pela tabela GetAR, pedido aparece na hora para técnicos ---
    if (flow === 'on_demand') {
      if (!clientId || !serviceTypeId) {
        throw new BadRequestException('No fluxo On Demand, clientId e serviceTypeId são obrigatórios.');
      }
      const serviceType = await this.prisma.serviceType.findFirst({
        where: { id: serviceTypeId, isActive: true },
      });
      if (!serviceType) {
        throw new BadRequestException('Tipo de serviço não encontrado ou inativo.');
      }
      let clientLat: number | null = null;
      let clientLng: number | null = null;
      if (addressId) {
        const addr = await this.prisma.address.findUnique({
          where: { id: addressId },
          select: { latitude: true, longitude: true },
        });
        if (addr?.latitude != null && addr?.longitude != null) {
          clientLat = addr.latitude;
          clientLng = addr.longitude;
        }
      }
      if (clientLat == null || clientLng == null) {
        const client = await this.prisma.user.findUnique({
          where: { id: clientId },
          select: { latitude: true, longitude: true },
        });
        if (!client) throw new BadRequestException('Cliente não encontrado.');
        clientLat = client.latitude ?? null;
        clientLng = client.longitude ?? null;
      }
      if (clientLat == null || clientLng == null) {
        throw new BadRequestException(
          'Para solicitação On Demand, o endereço do cliente precisa ter geolocalização (latitude/longitude).',
        );
      }

      const rawUrls = data.photoUrls;
      const photoUrls = Array.isArray(rawUrls)
        ? rawUrls.slice(0, 10).filter((u: any) => typeof u === 'string' && u.trim())
        : [];
      const photoData = photoUrls.map((url: string) => ({ url: url.trim() }));

      // Data/hora do serviço:
      // - Se o app NÃO enviar scheduledDate/period/startTime, o backend assume "agora" no horário do servidor
      //   e infere o período (Manhã/Tarde/Noite) com base na hora atual.
      // - Isso permite que a tela de detalhes mostre dia/horário mesmo para pedidos On Demand.
      let scheduledAt: Date | null = null;
      let periodValue: string | null = null;
      let startTimeValue: string | null = null;

      if (scheduledDate) {
        const parsed = new Date(scheduledDate);
        scheduledAt = isNaN(parsed.getTime()) ? new Date() : parsed;
        periodValue = period || null;
        startTimeValue = startTime || null;
      } else {
        const now = new Date();
        scheduledAt = now;
        const hour = now.getHours();

        if (period) {
          periodValue = period;
        } else if (hour < 12) {
          periodValue = 'Manhã';
        } else if (hour < 18) {
          periodValue = 'Tarde';
        } else {
          periodValue = 'Noite';
        }

        if (startTime) {
          startTimeValue = startTime;
        } else {
          const hh = String(now.getHours()).padStart(2, '0');
          const mm = String(now.getMinutes()).padStart(2, '0');
          startTimeValue = `${hh}:${mm}`;
        }
      }

      const service = await this.prisma.serviceRequest.create({
        data: {
          clientId,
          addressId: addressId || undefined,
          flow: 'on_demand',
          serviceTypeId: serviceType.id,
          type: serviceType.name,
          description: description || null,
          baseValue: serviceType.basePrice,
          status: 'Disponível',
           scheduledDate: scheduledAt,
           period: periodValue,
           startTime: startTimeValue,
          biddingEndsAt: null,
          photos: { create: photoData },
        },
        include: { serviceType: true },
      });

      // Push para técnicos próximos (ex.: raio 30 km)
      const radiusKm = typeof data.radiusKm === 'number' ? data.radiusKm : 30;
      const nearby = await this.getTechniciansNearby(clientLat, clientLng, radiusKm);
      for (const tech of nearby) {
        if (tech.deviceToken) {
          await this.notificationService.sendPush(
            tech.deviceToken,
            'Novo pedido disponível',
            `${serviceType.name} — R$ ${serviceType.basePrice.toFixed(2)} + deslocamento. Toque para ver.`,
          );
        }
      }

      return { message: 'Pedido On Demand criado. Técnicos próximos foram notificados.', service };
    }

    // --- Fluxo Agendamento (orçamentos): comportamento anterior ---
    if (!clientId || !type) {
      throw new BadRequestException('clientId e type são obrigatórios.');
    }

    try {
      const rawUrls = data.photoUrls;
      const photoUrls = Array.isArray(rawUrls)
        ? rawUrls.slice(0, 10).filter((u: any) => typeof u === 'string' && u.trim())
        : [];
      const photoData = photoUrls.map((url: string) => ({ url: url.trim() }));
      const endsAt = biddingEndsAt
        ? new Date(biddingEndsAt)
        : new Date(Date.now() + 24 * 60 * 60 * 1000);

      const service = await this.prisma.serviceRequest.create({
        data: {
          clientId,
          addressId: addressId || undefined,
          type,
          description: description || null,
          scheduledDate: scheduledDate ? new Date(scheduledDate) : null,
          period: period || null,
          startTime: startTime || null,
          status: 'Aguardando Orçamentos',
          biddingEndsAt: endsAt,
          photos: { create: photoData },
        },
      });

      return { message: 'Serviço solicitado com sucesso!', service };
    } catch (error: any) {
      console.error('[ServiceRequest.create]', error?.message ?? error);
      if (error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException('Erro ao solicitar serviço.');
    }
  }

  /** Lista pedidos On Demand disponíveis para o técnico (com valor estimado = base + deslocamento para ele). */
  async findAvailableForTechnician(options: {
    technicianId: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }) {
    const { technicianId, lat, lng, radiusKm = 50 } = options;
    const tech = await this.prisma.user.findUnique({
      where: { id: technicianId },
      select: {
        latitude: true,
        longitude: true,
        displacementPricePerKm: true,
        minDisplacementFee: true,
      },
    });
    if (!tech) throw new NotFoundException('Técnico não encontrado.');

    const useTechCoords = lat != null && lng != null ? { lat, lng } : 
      (tech.latitude != null && tech.longitude != null ? { lat: tech.latitude, lng: tech.longitude } : null);

    const list = await this.prisma.serviceRequest.findMany({
      where: {
        flow: 'on_demand',
        status: 'Disponível',
        technicianId: null,
      },
      include: {
        client: {
          select: {
            id: true,
            latitude: true,
            longitude: true,
            address: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
        serviceAddress: true,
        serviceType: true,
        photos: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const pricePerKm = tech.displacementPricePerKm ?? 2.5;
    const minFee = tech.minDisplacementFee ?? 10;

    const withEstimate = list.map((req) => {
      const addressSource = req.serviceAddress ?? req.client;
      const clientLat = addressSource?.latitude ?? req.client?.latitude;
      const clientLng = addressSource?.longitude ?? req.client?.longitude;
      const enrichedClient = this.enrichClientWithAddress(req);
      const distKm = useTechCoords && clientLat != null && clientLng != null
        ? this.haversineKm(useTechCoords.lat, useTechCoords.lng, clientLat, clientLng)
        : null;
      const displacementValue = distKm != null ? Math.max(minFee, distKm * pricePerKm) : minFee;
      const totalEstimated = (req.baseValue ?? 0) + displacementValue;
      // Serviços sem coordenadas sempre aparecem (inRadius = true)
      const inRadius = distKm != null && radiusKm > 0 ? distKm <= radiusKm : true;
      return {
        ...req,
        client: enrichedClient,
        distanceKm: distKm != null ? Math.round(distKm * 10) / 10 : null,
        displacementValueEstimated: Math.round(displacementValue * 100) / 100,
        totalEstimated: Math.round(totalEstimated * 100) / 100,
        inRadius,
      };
    });

    // Ordenar por distância (mais perto primeiro) e filtrar por raio se coordenadas disponíveis
    const filtered = useTechCoords && radiusKm > 0
      ? withEstimate.filter((r) => r.inRadius).sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
      : withEstimate.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    return filtered;
  }

  /** Técnico aceita pedido On Demand. Calcula deslocamento e define preço final. */
  async acceptRequest(serviceId: string, technicianId: string) {
    const service = await this.prisma.serviceRequest.findUnique({
      where: { id: serviceId },
      include: {
        client: { select: { latitude: true, longitude: true, deviceToken: true, name: true } },
        serviceAddress: { select: { latitude: true, longitude: true } },
        serviceType: true,
      },
    });
    if (!service) throw new NotFoundException('Pedido não encontrado.');
    if (service.flow !== 'on_demand') {
      throw new BadRequestException('Este pedido não é On Demand. Use o fluxo de orçamentos.');
    }
    if (service.status !== 'Disponível') {
      throw new BadRequestException('Este pedido já foi aceito ou não está mais disponível.');
    }
    if (service.technicianId) {
      throw new BadRequestException('Este pedido já possui técnico.');
    }

    const tech = await this.prisma.user.findUnique({
      where: { id: technicianId },
      select: {
        latitude: true,
        longitude: true,
        displacementPricePerKm: true,
        minDisplacementFee: true,
      },
    });
    if (!tech) throw new NotFoundException('Técnico não encontrado.');

    const pricePerKm = tech.displacementPricePerKm ?? 2.5;
    const minFee = tech.minDisplacementFee ?? 10;
    const addressSource = service.serviceAddress ?? service.client;
    const clientLat = addressSource?.latitude ?? service.client?.latitude;
    const clientLng = addressSource?.longitude ?? service.client?.longitude;
    const distKm =
      clientLat != null && clientLng != null && tech.latitude != null && tech.longitude != null
        ? this.haversineKm(tech.latitude, tech.longitude, clientLat, clientLng)
        : 0;
    const displacementValue = Math.max(minFee, distKm * pricePerKm);
    const totalPrice = (service.baseValue ?? 0) + displacementValue;

    await this.prisma.serviceRequest.update({
      where: { id: serviceId },
      data: {
        technicianId,
        status: 'Aceito',
        price: Math.round(totalPrice * 100) / 100,
        baseValue: service.baseValue ?? undefined,
        displacementValue: Math.round(displacementValue * 100) / 100,
        acceptedAt: new Date(),
      },
    });

    if (service.client?.deviceToken) {
      await this.notificationService.sendPush(
        service.client.deviceToken,
        'Técnico a caminho!',
        'Um técnico aceitou seu pedido. Você pode acompanhar a rota no app.',
      );
    }

    return {
      message: 'Pedido aceito. O cliente foi notificado.',
      serviceId,
      price: Math.round(totalPrice * 100) / 100,
      displacementValue: Math.round(displacementValue * 100) / 100,
    };
  }

  // 2. Histórico: Meus Serviços (cliente)
  async findAllByUser(userId: string) {
    if (!userId) throw new BadRequestException('UserId obrigatório');

    try {
      return await this.prisma.serviceRequest.findMany({
        where: { clientId: userId },
        include: {
          technician: { select: { name: true, photo: true } },
          serviceType: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar serviços.');
    }
  }

  /** Enriquece o objeto client com endereço do atendimento (serviceAddress se houver) e addressSummary. */
  private enrichClientWithAddress(service: { client: any; serviceAddress?: any }) {
    const source = service.serviceAddress ?? service.client;
    if (!source) return service.client;
    const base = service.client as any;
    const addr = service.serviceAddress
      ? { street: source.street, number: source.number, complement: source.complement, neighborhood: source.neighborhood, city: source.city, state: source.state }
      : { street: source.address, number: source.number, complement: source.complement, neighborhood: source.neighborhood, city: source.city, state: source.state };
    const { addressSummary, address: addressLine } = this.buildAddressDisplay(addr);
    return {
      ...base,
      address: addressLine,
      number: source.number,
      complement: source.complement ?? null,
      neighborhood: source.neighborhood,
      city: source.city,
      state: source.state,
      latitude: source.latitude ?? base.latitude,
      longitude: source.longitude ?? base.longitude,
      addressSummary,
    };
  }

  /** Pedidos que o técnico aceitou (On Demand ou agendados) — "Meus atendimentos". */
  async findAllByTechnician(technicianId: string) {
    if (!technicianId) throw new BadRequestException('technicianId obrigatório');
    const list = await this.prisma.serviceRequest.findMany({
      where: { technicianId },
      include: {
        client: { select: { id: true, name: true, photo: true, address: true, number: true, complement: true, neighborhood: true, city: true, state: true, latitude: true, longitude: true, phone: true } },
        serviceAddress: true,
        serviceType: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return list.map((s) => ({
      ...s,
      client: this.enrichClientWithAddress(s),
    }));
  }

  // Função auxiliar para calcular distância (Haversine)
  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Raio da Terra em km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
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
          serviceAddress: true,
          technician: true,
          serviceType: true,
          photos: true,
          payment: true,
          rating: true,
          offers: {
            include: { technician: true },
          },
        },
      });
      if (!service) throw new NotFoundException('Serviço não encontrado');

      // Se os links de fotos vieram de S3 e o bucket não for público,
      // o app não consegue baixar (AccessDenied). Então retornamos URLs pré-assinadas com TTL.
      if (Array.isArray(service.photos) && service.photos.length > 0) {
        service.photos = await Promise.all(
          service.photos.map(async (p: any) => {
            if (!p?.url || typeof p.url !== 'string') return p;
            return { ...p, url: await presignIfS3Url(p.url) };
          }),
        );
      }

      // Buscar oferta aceita para pegar o comentário
      const acceptedOffer = service.offers.find((offer) => offer.status === 'Aceito');

      // Se houver técnico, calcular contagem de serviços concluídos e distância (usar endereço do atendimento para lat/lng)
      const addressSource = service.serviceAddress ?? service.client;
      let technicianData = null;
      if (service.technician) {
        const totalServices = await this.prisma.serviceRequest.count({
          where: {
            technicianId: service.technician.id,
            status: 'Concluído',
          },
        });

        let distanceKm: number | null = null;
        const lat = addressSource?.latitude ?? service.client?.latitude;
        const lng = addressSource?.longitude ?? service.client?.longitude;
        if (
          service.technician.latitude != null &&
          service.technician.longitude != null &&
          lat != null &&
          lng != null
        ) {
          distanceKm = this.haversineKm(
            service.technician.latitude,
            service.technician.longitude,
            lat,
            lng,
          );
          distanceKm = Math.round(distanceKm * 10) / 10;
        }

        technicianData = {
          ...service.technician,
          totalServices,
          distanceKm,
        };
      }

      const isAssignedTechnician = technicianId && service.technicianId === technicianId;
      const shouldMaskAddress = technicianId != null && !isAssignedTechnician;

      const enrichedClient = this.enrichClientWithAddress(service);

      if (shouldMaskAddress && service.client) {
        const c = enrichedClient as any;
        const summary = [c.complement || '', c.neighborhood || '', c.city || '', c.state || '']
          .filter(Boolean)
          .join(' - ') || `${c.neighborhood || ''}, ${c.city || ''}, ${c.state || ''}`.replace(/^,\s*/, '');
        return {
          ...service,
          client: {
            ...enrichedClient,
            address: '(você verá completo após aprovação do orçamento)',
            number: '',
            addressMasked: true,
            addressSummary: summary.trim() || `${c.neighborhood || ''}, ${c.city || ''}, ${c.state || ''}`.trim(),
          },
          technician: technicianData,
          acceptedOffer: acceptedOffer
            ? {
                comment: acceptedOffer.comment,
                value: acceptedOffer.value,
              }
            : null,
        };
      }

      return {
        ...service,
        client: enrichedClient,
        technician: technicianData,
        acceptedOffer: acceptedOffer
          ? {
              comment: acceptedOffer.comment,
              value: acceptedOffer.value,
            }
          : null,
      };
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
    if (!['Aguardando Orçamentos', 'Pendente', 'Disponível'].includes(service.status))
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
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id },
      });
      if (!service) throw new NotFoundException('Serviço não encontrado.');

      const cancelledBy = data?.cancelledBy;
      if (!cancelledBy) {
        throw new BadRequestException('Campo "cancelledBy" é obrigatório (TECNICO ou CLIENTE).');
      }

      const isClient = cancelledBy === 'CLIENTE';
      const isTechnician = cancelledBy === 'TECNICO';

      // Regras de cancelamento:
      // - CLIENTE: pode cancelar livremente enquanto o atendimento não começou
      //            (status iniciais, antes de "Em Andamento"/"Concluído"/"Cancelado").
      // - TÉCNICO: mantém a regra anterior (pode cancelar até "Em Andamento").
      const earlyStatusesForClient = ['Disponível', 'Aceito', 'Aguardando Orçamentos', 'Pendente'];
      let cancellable = false;

      if (isClient) {
        cancellable = earlyStatusesForClient.includes(service.status);
      } else if (isTechnician) {
        cancellable = ['Disponível', 'Aceito', 'Em Andamento'].includes(service.status);
      }

      if (!cancellable) {
        throw new BadRequestException(
          'Este serviço não pode ser cancelado no status atual.',
        );
      }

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
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Erro ao cancelar.');
    }
  }

  // 7. Técnico Chegou (com validação de localização e biometria)
  async confirmArrival(
    id: string,
    data: {
      biometricValidated: boolean;
      latitude?: number;
      longitude?: number;
      technicianId: string;
    },
  ) {
    try {
      // Validar biometria
      if (!data.biometricValidated) {
        throw new BadRequestException('Biometria falhou.');
      }

      // Buscar serviço com dados do cliente (e endereço do atendimento se houver)
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id },
        include: {
          client: {
            select: {
              latitude: true,
              longitude: true,
              address: true,
              number: true,
              neighborhood: true,
              city: true,
              deviceToken: true,
            },
          },
          serviceAddress: { select: { latitude: true, longitude: true } },
          technician: {
            select: {
              id: true,
            },
          },
        },
      });

      if (!service) throw new NotFoundException('Serviço não encontrado.');

      // Validar que o técnico é o responsável pelo serviço
      if (service.technicianId !== data.technicianId) {
        throw new BadRequestException('Você não é o técnico responsável por este serviço.');
      }

      // Validar status
      if (service.status !== 'Aceito') {
        throw new BadRequestException('Apenas serviços com status "Aceito" podem ter chegada confirmada.');
      }

      const addrCoords = service.serviceAddress ?? service.client;
      // Validar localização se fornecida
      if (data.latitude != null && data.longitude != null) {
        if (addrCoords.latitude == null || addrCoords.longitude == null) {
          throw new BadRequestException(
            'Endereço do cliente não possui coordenadas. Não é possível validar localização.',
          );
        }

        const distanceKm = this.haversineKm(
          data.latitude,
          data.longitude,
          addrCoords.latitude,
          addrCoords.longitude,
        );

        // Raio máximo permitido: 100 metros (0.1 km)
        const MAX_DISTANCE_KM = 0.1;

        if (distanceKm > MAX_DISTANCE_KM) {
          throw new BadRequestException(
            `Você está muito longe do local do serviço. Distância: ${distanceKm.toFixed(2)}km. Máximo permitido: ${MAX_DISTANCE_KM * 1000}m.`,
          );
        }
      }

      // Atualizar serviço
      await this.prisma.serviceRequest.update({
        where: { id },
        data: {
          status: 'Em Andamento',
          biometricCheckIn: true,
          checkInAt: new Date(),
        },
      });

      // Enviar notificação para o cliente
      if (service.client.deviceToken) {
        await this.notificationService.sendPush(
          service.client.deviceToken,
          'Técnico chegou! 🚗',
          'O técnico confirmou a chegada no local do serviço.',
        );
      }

      return {
        message: 'Chegada confirmada. Serviço iniciado.',
        distanceKm: data.latitude != null && data.longitude != null && addrCoords.latitude != null && addrCoords.longitude != null
          ? this.haversineKm(
              data.latitude,
              data.longitude,
              addrCoords.latitude,
              addrCoords.longitude,
            )
          : null,
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw new InternalServerErrorException('Erro ao confirmar chegada.');
    }
  }

  // 7b. Cliente Confirma Chegada do Técnico (com validação de localização e biometria)
  async confirmArrivalClient(
    id: string,
    data: {
      biometricValidated: boolean;
      latitude?: number;
      longitude?: number;
      clientId: string;
    },
  ) {
    try {
      // Validar biometria
      if (!data.biometricValidated) {
        throw new BadRequestException('Biometria falhou.');
      }

      // Buscar serviço com dados do cliente e técnico (e endereço do atendimento se houver)
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id },
        include: {
          client: {
            select: {
              id: true,
              name: true,
              latitude: true,
              longitude: true,
              address: true,
              number: true,
              neighborhood: true,
              city: true,
              deviceToken: true,
            },
          },
          serviceAddress: { select: { latitude: true, longitude: true } },
          technician: {
            select: {
              id: true,
              name: true,
              latitude: true,
              longitude: true,
              deviceToken: true,
            },
          },
        },
      });

      if (!service) throw new NotFoundException('Serviço não encontrado.');

      // Validar que o cliente é o dono do serviço
      if (service.clientId !== data.clientId) {
        throw new BadRequestException('Você não é o cliente responsável por este serviço.');
      }

      // Validar status
      if (service.status !== 'Aceito') {
        throw new BadRequestException('Apenas serviços com status "Aceito" podem ter chegada confirmada.');
      }

      // Validar que há técnico atribuído
      if (!service.technicianId) {
        throw new BadRequestException('Este serviço ainda não possui técnico atribuído.');
      }

      const addrCoords = service.serviceAddress ?? service.client;
      // Validar localização se fornecida
      if (data.latitude != null && data.longitude != null) {
        if (addrCoords.latitude == null || addrCoords.longitude == null) {
          throw new BadRequestException(
            'Seu endereço não possui coordenadas. Não é possível validar localização.',
          );
        }

        const distanceKm = this.haversineKm(
          data.latitude,
          data.longitude,
          addrCoords.latitude,
          addrCoords.longitude,
        );

        // Raio máximo permitido: 100 metros (0.1 km)
        const MAX_DISTANCE_KM = 0.1;

        if (distanceKm > MAX_DISTANCE_KM) {
          throw new BadRequestException(
            `Você está muito longe do local do serviço. Distância: ${distanceKm.toFixed(2)}km. Máximo permitido: ${MAX_DISTANCE_KM * 1000}m.`,
          );
        }
      }

      // Atualizar serviço
      await this.prisma.serviceRequest.update({
        where: { id },
        data: {
          status: 'Em Andamento',
          biometricCheckIn: true,
          checkInAt: new Date(),
        },
      });

      // Enviar notificação para o técnico
      if (service.technician?.deviceToken) {
        await this.notificationService.sendPush(
          service.technician.deviceToken,
          'Cliente confirmou sua chegada! ✅',
          `O cliente ${service.client.name || 'Cliente'} confirmou que você chegou no local.`,
        );
      }

      return {
        message: 'Chegada do técnico confirmada. Serviço iniciado.',
        distanceKm: data.latitude != null && data.longitude != null && addrCoords.latitude != null && addrCoords.longitude != null
          ? this.haversineKm(
              data.latitude,
              data.longitude,
              addrCoords.latitude,
              addrCoords.longitude,
            )
          : null,
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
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
        serviceAddress: true,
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
    const addr = service.serviceAddress ?? service.client;
    const street = addr && 'street' in addr ? addr.street : (addr && 'address' in addr ? addr.address : null);
    const addressLine = [
      street,
      addr?.number,
      addr?.complement,
      [addr?.neighborhood, addr?.city, addr?.state].filter(Boolean).join(', '),
    ]
      .filter(Boolean)
      .join(', ');

    const receiptAvailable = service.status === 'Concluído' && service.finishedAt != null;

    return {
      receiptAvailable,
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
      splitBreakdown: service.payment
        ? {
            platformShare: service.payment.platformShare ?? null,
            technicianShare: service.payment.technicianShare ?? null,
          }
        : null,
      documents: service.invoiceNumber || service.invoiceUrl
        ? [{ type: 'NF', number: service.invoiceNumber ?? '-', url: service.invoiceUrl }]
        : [],
      invoiceNumber: service.invoiceNumber,
      invoiceUrl: service.invoiceUrl,
    };
  }

  /** Gera o recibo em PDF para download (botão "Gerar recibo" no app). */
  async getReceiptPdf(id: string): Promise<Buffer> {
    const data = await this.getReceipt(id);
    if (!data.receiptAvailable) {
      throw new BadRequestException('Recibo só está disponível para serviços concluídos.');
    }

    return new Promise((resolve, reject) => {
      const doc = new (PDFDocument as any)({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const titulo = 'RECIBO DE ATENDIMENTO';
      doc.fontSize(18).text(titulo, { align: 'center' });
      doc.moveDown();
      doc.fontSize(10);

      const fmt = (v: any) => (v != null && v !== '' ? String(v) : '—');
      const fmtDate = (d: Date | string | null) =>
        d ? new Date(d).toLocaleDateString('pt-BR') + ' ' + new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
      const fmtMoney = (n: number | null) => (n != null ? 'R$ ' + Number(n).toFixed(2).replace('.', ',') : '—');

      doc.text(`Número do serviço: ${fmt(data.serviceNumberFormatted)}`);
      doc.text(`Tipo: ${fmt(data.type)}`);
      doc.text(`Data prevista: ${fmtDate(data.scheduledDate)}`);
      if (data.period || data.startTime) doc.text(`Período / Horário: ${fmt(data.period)} ${fmt(data.startTime)}`.trim());
      doc.text(`Valor: ${fmtMoney(data.price)}`);
      doc.moveDown();

      if (data.client) {
        doc.text('Cliente:', { continued: false });
        doc.text(`  ${fmt(data.client.name)}`);
        doc.text(`  Endereço: ${fmt((data.client as any).addressLine)}`);
        doc.text(`  Telefone: ${fmt(data.client.phone)}`);
        doc.moveDown();
      }

      if (data.technician) {
        doc.text('Técnico: ' + fmt(data.technician.name));
        doc.moveDown();
      }

      if (data.payment) {
        doc.text(`Forma de pagamento: ${fmt(data.payment.paymentMethod)}`);
        doc.moveDown();
      }

      if (data.finishedAt) {
        doc.text(`Data de conclusão: ${fmtDate(data.finishedAt)}`);
      }

      doc.end();
    });
  }

  // 8. Finalizar Serviço (com valor final e serviço adicional – "Confirmar valor do serviço")
  async complete(
    id: string,
    data?: { finalAmount?: number; additionalServiceDescription?: string; technicianId?: string },
  ) {
    try {
      // Buscar serviço para validações
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id },
        include: {
          client: {
            select: {
              id: true,
              name: true,
              deviceToken: true,
            },
          },
          technician: {
            select: {
              id: true,
            },
          },
          offers: {
            where: { status: 'Aceito' },
            take: 1,
          },
        },
      });

      if (!service) throw new NotFoundException('Serviço não encontrado.');

      // Validar status
      if (service.status !== 'Em Andamento') {
        throw new BadRequestException('Apenas serviços com status "Em Andamento" podem ser finalizados.');
      }

      // Validar técnico se technicianId for fornecido
      if (data?.technicianId) {
        if (service.technicianId !== data.technicianId) {
          throw new BadRequestException('Você não é o técnico responsável por este serviço.');
        }
      }

      // Validar que há técnico atribuído
      if (!service.technicianId) {
        throw new BadRequestException('Este serviço não possui técnico atribuído.');
      }

      // Obter valor inicial do orçamento aceito
      const acceptedOffer = service.offers[0];
      const initialAmount = acceptedOffer?.value ?? service.price ?? 0;

      // Preparar dados de atualização
      const updateData: any = {
        status: 'Concluído',
        finishedAt: new Date(),
        biometricCheckOut: true,
        checkOutAt: new Date(),
      };

      // Se finalAmount for fornecido, usar ele; senão, manter o valor do orçamento
      if (data?.finalAmount != null) {
        updateData.price = data.finalAmount;
      } else {
        // Se não fornecido, manter o valor do orçamento aceito
        updateData.price = initialAmount;
      }

      // Adicionar descrição de serviço adicional se fornecida
      if (data?.additionalServiceDescription != null) {
        updateData.additionalServiceDescription = data.additionalServiceDescription;
      }

      // Gerar número do recibo/nota ao finalizar (para a tela de recibo ficar disponível no app)
      const now = new Date();
      const dateStr = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
      updateData.invoiceNumber = `REC-${dateStr}-${id.slice(0, 8).toUpperCase()}`;

      // Atualizar serviço
      const updatedService = await this.prisma.serviceRequest.update({
        where: { id },
        data: updateData,
        include: {
          client: {
            select: {
              id: true,
              name: true,
              photo: true,
            },
          },
          technician: {
            select: {
              id: true,
              name: true,
              photo: true,
            },
          },
          offers: {
            where: { status: 'Aceito' },
            take: 1,
          },
        },
      });

      // Enviar notificação para o cliente
      if (service.client?.deviceToken) {
        await this.notificationService.sendPush(
          service.client.deviceToken,
          'Serviço finalizado! ✅',
          `O técnico ${updatedService.technician?.name || 'Técnico'} finalizou o atendimento.`,
        );
      }

      return {
        message: 'Serviço finalizado com sucesso.',
        service: {
          id: updatedService.id,
          status: updatedService.status,
          price: updatedService.price,
          finalAmount: updatedService.price,
          initialAmount: initialAmount,
          additionalServiceDescription: updatedService.additionalServiceDescription,
          finishedAt: updatedService.finishedAt,
          checkInAt: updatedService.checkInAt,
          checkOutAt: updatedService.checkOutAt,
        },
      };
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Erro ao finalizar.');
    }
  }

  // 9. Avaliar
  async rate(data: any) {
    try {
      // Validar se o serviço existe e está concluído
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id: data.serviceId },
      });
      if (!service) throw new NotFoundException('Serviço não encontrado.');
      if (service.status !== 'Concluído') {
        throw new BadRequestException('Apenas serviços concluídos podem ser avaliados.');
      }

      // Validar se já existe avaliação
      const existingRating = await this.prisma.rating.findUnique({
        where: { serviceId: data.serviceId },
      });
      if (existingRating) {
        throw new BadRequestException('Este serviço já foi avaliado.');
      }

      // Converter tags de array para string (se for array)
      let tagsString: string | null = null;
      if (data.tags) {
        if (Array.isArray(data.tags)) {
          tagsString = data.tags.join(',');
        } else if (typeof data.tags === 'string') {
          tagsString = data.tags;
        }
      }

      const rating = await this.prisma.rating.create({
        data: {
          serviceId: data.serviceId,
          stars: data.stars,
          comment: data.comment || null,
          tags: tagsString,
          clientId: data.clientId,
          technicianId: data.technicianId,
        },
      });

      // Atualizar média de estrelas do técnico
      const technicianRatings = await this.prisma.rating.findMany({
        where: { technicianId: data.technicianId },
      });
      if (technicianRatings.length > 0) {
        const averageStars =
          technicianRatings.reduce((sum, r) => sum + r.stars, 0) / technicianRatings.length;
        await this.prisma.user.update({
          where: { id: data.technicianId },
          data: { stars: Math.round(averageStars * 10) / 10 }, // Arredondar para 1 casa decimal
        });
      }

      return { message: 'Avaliação enviada!', rating };
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Erro ao avaliar.');
    }
  }
}