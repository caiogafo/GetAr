import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { toPublicUploadUrl } from '../common/url.util';

/** Categorias disponíveis para técnico no primeiro acesso (tela Bem-vindo). */
export const TECHNICIAN_CATEGORIES = ['Pintar', 'Manutenção'] as const;

export type TechnicianCategory = (typeof TECHNICIAN_CATEGORIES)[number];

@Injectable()
export class TechnicianService {
  constructor(private prisma: PrismaService) {}

  /** Monta addressSummary e address (linha única) para o Android. */
  private buildAddressDisplay(obj: { street?: string; address?: string; number?: string; complement?: string | null; neighborhood?: string; city?: string; state?: string }) {
    const street = obj.street ?? obj.address ?? '';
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

  /** Enriquece client com endereço do atendimento (serviceAddress se houver) e addressSummary. */
  private enrichClientWithAddress(service: { client: any; serviceAddress?: any }) {
    const source = service.serviceAddress ?? service.client;
    if (!source) return service.client;
    const base = service.client as any;
    const addr = service.serviceAddress
      ? { street: source.street, number: source.number, complement: source.complement, neighborhood: source.neighborhood, city: source.city, state: source.state }
      : { address: source.address, number: source.number, complement: source.complement, neighborhood: source.neighborhood, city: source.city, state: source.state };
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

  /** Lista categorias para o dropdown da tela Bem-vindo (por enquanto: Pintar e Manutenção). */
  getCategories(): string[] {
    return [...TECHNICIAN_CATEGORIES];
  }

  /**
   * Salva dados do primeiro acesso do técnico (tela Bem-vindo):
   * categoria, descrição do trabalho e até 5 fotos do portfólio.
   */
  async saveFirstAccess(
    userId: string,
    data: {
      category: string;
      workDescription?: string;
      portfolioUrls?: string[];
    },
  ) {
    const { category, workDescription, portfolioUrls = [] } = data;

    if (portfolioUrls.length > 5) {
      throw new Error('O portfólio pode ter no máximo 5 fotos.');
    }

    // Valida categoria
    if (!TECHNICIAN_CATEGORIES.includes(category as TechnicianCategory)) {
      throw new Error(`Categoria inválida. Use: ${TECHNICIAN_CATEGORIES.join(', ')}`);
    }

    // Garante que nenhuma URL é undefined/null/vazia antes de salvar no banco
    const validUrls = portfolioUrls.filter((url) => typeof url === 'string' && url.trim().length > 0);
    if (portfolioUrls.length > 0 && validUrls.length !== portfolioUrls.length) {
      const invalidCount = portfolioUrls.length - validUrls.length;
      throw new Error(
        `${invalidCount} foto(s) não geraram URL válida após o upload. ` +
        `Verifique a configuração do storage (S3/local) e tente novamente.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          category,
          workDescription: workDescription ?? null,
        },
      });

      await tx.technicianPortfolioPhoto.deleteMany({ where: { userId } });

      if (validUrls.length > 0) {
        await tx.technicianPortfolioPhoto.createMany({
          data: validUrls.map((url, index) => ({
            userId,
            url,
            order: index,
          })),
        });
      }
    });

    return this.getFirstAccessProfile(userId);
  }

  /** Retorna perfil de primeiro acesso do técnico (categoria, descrição, portfólio). */
  async getFirstAccessProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        category: true,
        workDescription: true,
        portfolioPhotos: {
          orderBy: { order: 'asc' },
          select: { id: true, url: true, order: true },
        },
      },
    });
    if (!user) throw new Error('Usuário não encontrado.');
    const baseUrl = process.env.APP_URL || 'http://localhost:3000';
    const portfolioPhotos = (user.portfolioPhotos || []).map((p: any) => ({
      ...p,
      photoUrl: p.url?.startsWith('http') ? p.url : `${baseUrl}/uploads/${p.url}`,
    }));
    return { ...user, portfolioPhotos };
  }

  /**
   * Dashboard da Home do técnico (Visão geral):
   * orçamentos pendentes, serviços agendados, finalizados no mês.
   */
  async getDashboard(technicianId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [orcamentosPendentes, servicosAgendados, finalizadosNoMes] = await Promise.all([
      this.prisma.serviceOffer.count({
        where: {
          technicianId,
          status: 'Pendente',
        },
      }),
      this.prisma.serviceRequest.count({
        where: {
          technicianId,
          status: { in: ['Aceito', 'Em Andamento'] },
        },
      }),
      this.prisma.serviceRequest.count({
        where: {
          technicianId,
          status: 'Concluído',
          finishedAt: { gte: startOfMonth, lte: now },
        },
      }),
    ]);

    return {
      orcamentosPendentes,
      servicosAgendados,
      finalizadosNoMes,
    };
  }

  /**
   * Serviços disponíveis no mapa (para o técnico enviar orçamento).
   * Se viewport (swLat, swLng, neLat, neLng) for passado, retorna só serviços na área visível do mapa.
   * Alternativa: center + radiusKm para filtro por raio.
   */
  async getAvailableServicesOnMap(
    technicianId: string,
    options?: {
      /** Viewport do mapa: canto sul-oeste e norte-leste (só serviços nessa área). */
      viewport?: { swLat: number; swLng: number; neLat: number; neLng: number };
      /** Alternativa: centro + raio em km. */
      lat?: number;
      lng?: number;
      radiusKm?: number;
    },
  ) {
    const services = await this.prisma.serviceRequest.findMany({
      where: {
        technicianId: null,
        status: { in: ['Aguardando Orçamentos', 'Pendente', 'Disponível'] },
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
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
        serviceAddress: {
          select: {
            latitude: true,
            longitude: true,
            street: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
        photos: { select: { id: true, url: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const withCoords = services
      .map((s) => {
        const lat = s.serviceAddress?.latitude ?? s.client.latitude;
        const lng = s.serviceAddress?.longitude ?? s.client.longitude;
        return { ...s, _mapLat: lat, _mapLng: lng, client: this.enrichClientWithAddress(s as any) };
      })
      .filter((s: any) => s._mapLat != null && s._mapLng != null);

    // 1) Filtro por viewport (área que o técnico está vendo no mapa)
    if (options?.viewport) {
      const { swLat, swLng, neLat, neLng } = options.viewport;
      const minLat = Math.min(swLat, neLat);
      const maxLat = Math.max(swLat, neLat);
      const minLng = Math.min(swLng, neLng);
      const maxLng = Math.max(swLng, neLng);
      return withCoords.filter((s) => {
        const lat = s._mapLat!;
        const lng = s._mapLng!;
        return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
      }).map(({ _mapLat, _mapLng, ...rest }: any) => rest);
    }

    // 2) Filtro por centro + raio (alternativa)
    if (options?.lat != null && options?.lng != null && options?.radiusKm != null) {
      const radiusKm = options.radiusKm;
      return withCoords.filter((s) => {
        const dist = this._haversineKm(
          options.lat!,
          options.lng!,
          s._mapLat!,
          s._mapLng!,
        );
        return dist <= radiusKm;
      }).map(({ _mapLat, _mapLng, ...rest }: any) => rest);
    }

    return withCoords.map(({ _mapLat, _mapLng, ...rest }: any) => rest);
  }

  /**
   * Lista de serviços disponíveis para orçamento (tela Lista - aba Orçamentos).
   * Inclui distância do técnico, status do orçamento do técnico (se já enviou) e info de vencimento.
   */
  async getAvailableServicesForList(
    technicianId: string,
    techLat?: number,
    techLng?: number,
  ) {
    const services = await this.prisma.serviceRequest.findMany({
      where: {
        technicianId: null,
        status: { in: ['Aguardando Orçamentos', 'Pendente', 'Disponível'] },
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            photo: true,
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
        photos: { select: { id: true, url: true } },
        offers: {
          where: { technicianId },
          select: { id: true, status: true, value: true, comment: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return services.map((s) => {
      const myOffer = s.offers[0];
      const clientLat = s.client.latitude;
      const clientLng = s.client.longitude;
      const distanceKm =
        techLat != null && techLng != null && clientLat != null && clientLng != null
          ? this._haversineKm(techLat, techLng, clientLat, clientLng)
          : null;

      let listStatus: 'disponivel' | 'pendente' | 'recusado' | 'expirado' = 'disponivel';
      let expiresInMinutes: number | null = null;
      if (s.biddingEndsAt) {
        if (s.biddingEndsAt < now) {
          listStatus = myOffer ? (myOffer.status === 'Rejeitado' ? 'recusado' : 'expirado') : 'expirado';
        } else {
          expiresInMinutes = Math.max(
            0,
            Math.round((s.biddingEndsAt.getTime() - now.getTime()) / 60000),
          );
          if (myOffer) {
            listStatus = myOffer.status === 'Rejeitado' ? 'recusado' : 'pendente';
          } else {
            listStatus = 'disponivel';
          }
        }
      } else if (myOffer) {
        listStatus = myOffer.status === 'Rejeitado' ? 'recusado' : 'pendente';
      }

      return {
        ...s,
        distanceKm: distanceKm != null ? Math.round(distanceKm * 10) / 10 : null,
        myOffer: myOffer ?? null,
        listStatus,
        expiresInMinutes,
      };
    });
  }

  /**
   * Serviços agendados do técnico (tela Lista - aba Agendados).
   * Client traz endereço do atendimento (serviceAddress se houver) e addressSummary.
   */
  async getScheduledServicesForTechnician(technicianId: string) {
    const list = await this.prisma.serviceRequest.findMany({
      where: {
        technicianId,
        status: { in: ['Aceito', 'Em Andamento'] },
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            photo: true,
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
        photos: { select: { id: true, url: true } },
      },
      orderBy: { scheduledDate: 'asc' },
    });
    return list.map((s) => ({
      ...s,
      client: this.enrichClientWithAddress(s),
    }));
  }

  /**
   * Serviços finalizados do técnico (tela Lista - cards "Finalizado").
   * Client traz endereço do atendimento (serviceAddress se houver) e addressSummary.
   */
  async getCompletedServicesForTechnician(technicianId: string) {
    const list = await this.prisma.serviceRequest.findMany({
      where: {
        technicianId,
        status: 'Concluído',
      },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            photo: true,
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
        photos: { select: { id: true, url: true } },
      },
      orderBy: { finishedAt: 'desc' },
    });
    return list.map((s) => ({
      ...s,
      client: this.enrichClientWithAddress(s),
    }));
  }

  /**
   * Atividades/pedidos – aba "Serviços": ganhos do mês (brutos/líquidos) + meus últimos serviços.
   */
  async getActivitySummary(technicianId: string, month: number, year: number) {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59, 999);

    const completed = await this.prisma.serviceRequest.findMany({
      where: {
        technicianId,
        status: 'Concluído',
        finishedAt: { gte: start, lte: end },
      },
      select: { price: true },
    });

    const total = completed.reduce((sum, s) => sum + (s.price ?? 0), 0);
    const ganhosBrutos = Math.round(total * 100) / 100;
    const ganhosLiquidos = ganhosBrutos; // Por enquanto igual; depois aplicar taxa da plataforma

    const lastServices = await this.prisma.serviceRequest.findMany({
      where: { technicianId, status: 'Concluído' },
      select: {
        id: true,
        type: true,
        finishedAt: true,
        price: true,
        status: true,
      },
      orderBy: { finishedAt: 'desc' },
      take: 10,
    });

    const monthNames = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
    const periodLabel = `${monthNames[month - 1]}/${String(year).slice(2)}`;

    return {
      period: periodLabel,
      periodMonth: month,
      periodYear: year,
      ganhosBrutos,
      ganhosLiquidos,
      lastServices: lastServices.map((s) => ({
        id: s.id,
        type: s.type,
        date: s.finishedAt,
        status: 'Concluído',
        price: s.price,
      })),
    };
  }

  /**
   * Atividades/pedidos – aba "Encerrados": serviços concluídos com filtro de período e total de ganhos.
   */
  async getClosedServicesWithEarnings(
    technicianId: string,
    options?: { month?: number; year?: number },
  ) {
    const where: any = { technicianId, status: 'Concluído' };
    if (options?.month != null && options?.year != null) {
      const start = new Date(options.year, options.month - 1, 1);
      const end = new Date(options.year, options.month, 0, 23, 59, 59, 999);
      where.finishedAt = { gte: start, lte: end };
    }

    const services = await this.prisma.serviceRequest.findMany({
      where,
      include: {
        client: {
          select: {
            id: true,
            name: true,
            photo: true,
            address: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
      },
      orderBy: { finishedAt: 'desc' },
    });

    const totalGanhosPeriodo = services.reduce((sum, s) => sum + (s.price ?? 0), 0);

    return {
      services,
      totalGanhosPeriodo: Math.round(totalGanhosPeriodo * 100) / 100,
    };
  }

  /**
   * Atividades/pedidos – aba "Histórico": todos os serviços em que o técnico participou,
   * com displayStatus (Aberto, Cancelado, Recusado, Finalizado).
   */
  async getActivityHistory(technicianId: string, limit = 50) {
    const assigned = await this.prisma.serviceRequest.findMany({
      where: { technicianId },
      include: {
        client: { select: { id: true, name: true, photo: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const rejectedOffers = await this.prisma.serviceOffer.findMany({
      where: {
        technicianId,
        status: 'Rejeitado',
      },
      include: {
        serviceRequest: {
          include: {
            client: { select: { id: true, name: true, photo: true } },
          },
        },
      },
    });

    const assignedIds = new Set(assigned.map((s) => s.id));
    const rejectedServices = rejectedOffers
      .filter((o) => !assignedIds.has(o.serviceRequestId))
      .map((o) => ({
        ...o.serviceRequest,
        displayStatus: 'Recusado' as const,
        myOfferRejected: true,
      }));

    const mapStatus = (status: string): 'Aberto' | 'Cancelado' | 'Recusado' | 'Finalizado' => {
      if (status === 'Concluído') return 'Finalizado';
      if (status === 'Cancelado') return 'Cancelado';
      if (status === 'Aceito' || status === 'Em Andamento') return 'Aberto';
      return 'Aberto';
    };

    const assignedWithDisplay = assigned.map((s) => ({
      ...s,
      displayStatus: mapStatus(s.status),
      myOfferRejected: false,
    }));

    const combined = [...assignedWithDisplay];
    for (const r of rejectedServices) {
      if (!assignedIds.has((r as any).id)) combined.push(r as any);
    }
    combined.sort((a, b) => {
      const dateA = (a as any).createdAt?.getTime() ?? 0;
      const dateB = (b as any).createdAt?.getTime() ?? 0;
      return dateB - dateA;
    });

    return combined.slice(0, limit);
  }

  /** Distância aproximada em km (Haversine). */
  private _haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  async getPublicProfile(technicianId: string) {
    const tech = await this.prisma.user.findUnique({
      where: { id: technicianId },
      select: {
        id: true,
        name: true,
        photo: true,
        stars: true,
        createdAt: true,
        technicianServices: {
          where: { status: 'Concluído' },
          select: {
            id: true,
            rating: {
              select: {
                stars: true,
                comment: true,
                clientId: true,
              },
            },
          },
        },
      },
    });

    if (!tech) throw new Error('Técnico não encontrado.');

    const completedServices = tech.technicianServices;
    const totalServices = completedServices.length;
    const reviews = completedServices
      .filter((s) => s.rating != null)
      .map((s) => s.rating!);

    const totalReviews = reviews.length;
    const fiveStarServices = reviews.filter((r) => r.stars === 5).length;

    // Busca nome e foto dos clientes que avaliaram
    const clientIds = [...new Set(reviews.map((r) => r.clientId))];
    const clients = await this.prisma.user.findMany({
      where: { id: { in: clientIds } },
      select: { id: true, name: true, photo: true },
    });
    const clientMap = Object.fromEntries(clients.map((c) => [c.id, c]));

    const reviewList = reviews.map((r) => ({
      clientName: clientMap[r.clientId]?.name ?? 'Cliente',
      clientPhotoUrl: clientMap[r.clientId]?.photo ?? null,
      stars: r.stars,
      comment: r.comment ?? null,
    }));

    return {
      id: tech.id,
      name: tech.name,
      photoUrl: tech.photo ?? null,
      rating: tech.stars ?? 5.0,
      totalReviews,
      totalServices,
      fiveStarServices,
      memberSince: tech.createdAt.toISOString().split('T')[0],
      reviews: reviewList,
    };
  }

  async getNearbyTechs() {
    try {
      // Busca usuários que são TECNICO e possuem coordenadas cadastradas
      const techs = await this.prisma.user.findMany({
        where: {
          role: 'TECNICO',
          latitude: { not: null },
          longitude: { not: null },
        },
        select: {
          id: true,
          name: true,
          latitude: true,
          longitude: true,
          photo: true,
          stars: true, // Inclui a avaliação
        },
      });

      // Formata a URL da foto se necessário
      const formattedTechs = techs.map((tech) => ({
        ...tech,
        photoUrl: toPublicUploadUrl(tech.photo),
      }));

      return formattedTechs;
    } catch (error) {
      console.error('Erro ao buscar técnicos:', error);
      throw new Error('Erro ao buscar técnicos próximos.');
    }
  }
}