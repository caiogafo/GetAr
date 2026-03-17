import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  /**
   * Dashboard gerencial – KPIs: Total de Usuários, Pedidos priorizados, Total de solicitações, Faturamento.
   */
  async getDashboard() {
    const [
      totalUsuarios,
      totalClientes,
      totalTecnicos,
      pedidosPriorizados,
      totalSolicitacoes,
      faturamentoResult,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: 'CLIENTE' } }),
      this.prisma.user.count({ where: { role: 'TECNICO' } }),
      this.prisma.serviceRequest.count({
        where: { status: { in: ['Aceito', 'Em Andamento'] } },
      }),
      this.prisma.serviceRequest.count(),
      this.prisma.serviceRequest.aggregate({
        where: { status: 'Concluído', price: { not: null } },
        _sum: { price: true },
      }),
    ]);

    const faturamento = Math.round((faturamentoResult._sum.price ?? 0) * 100) / 100;

    return {
      totalUsuarios,
      totalClientes,
      totalTecnicos,
      pedidosPriorizados,
      totalSolicitacoes,
      faturamento,
    };
  }

  /**
   * Dados para os gráficos de tendência do dashboard (Usuários e Técnicos por período).
   * period: 'day' | 'week' | 'month' | 'year'
   */
  async getDashboardTrends(period: 'day' | 'week' | 'month' | 'year' = 'month') {
    const now = new Date();
    let startDate: Date;
    let bucketSize: 'day' | 'week' | 'month' | 'year' = 'month';
    let buckets: { label: string; key: string }[] = [];

    if (period === 'day') {
      startDate = new Date(now);
      startDate.setDate(startDate.getDate() - 30);
      bucketSize = 'day';
      for (let i = 0; i < 30; i++) {
        const d = new Date(startDate);
        d.setDate(d.getDate() + i);
        buckets.push({
          label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          key: d.toISOString().slice(0, 10),
        });
      }
    } else if (period === 'week') {
      startDate = new Date(now);
      startDate.setDate(startDate.getDate() - 12 * 7);
      bucketSize = 'week';
      for (let i = 0; i < 12; i++) {
        const d = new Date(startDate);
        d.setDate(d.getDate() + i * 7);
        const weekEnd = new Date(d);
        weekEnd.setDate(weekEnd.getDate() + 6);
        buckets.push({
          label: `S${i + 1}`,
          key: d.toISOString().slice(0, 10),
        });
      }
    } else if (period === 'month') {
      startDate = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      bucketSize = 'month';
      for (let i = 0; i < 12; i++) {
        const d = new Date(startDate.getFullYear(), startDate.getMonth() + i, 1);
        buckets.push({
          label: d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
          key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        });
      }
    } else {
      startDate = new Date(now.getFullYear() - 5, 0, 1);
      bucketSize = 'year';
      for (let i = 0; i < 6; i++) {
        const y = startDate.getFullYear() + i;
        buckets.push({ label: String(y), key: String(y) });
      }
    }

    const [users, technicians] = await Promise.all([
      this.prisma.user.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true },
      }),
      this.prisma.user.findMany({
        where: { role: 'TECNICO', createdAt: { gte: startDate } },
        select: { createdAt: true },
      }),
    ]);

    const getBucketKey = (date: Date) => {
      if (bucketSize === 'day') return date.toISOString().slice(0, 10);
      if (bucketSize === 'week') {
        const d = new Date(date);
        d.setDate(d.getDate() - d.getDay());
        return d.toISOString().slice(0, 10);
      }
      if (bucketSize === 'month') return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return String(date.getFullYear());
    };

    const usuariosPorBucket: Record<string, number> = {};
    const tecnicosPorBucket: Record<string, number> = {};
    buckets.forEach((b) => {
      usuariosPorBucket[b.key] = 0;
      tecnicosPorBucket[b.key] = 0;
    });

    users.forEach((u) => {
      const key = getBucketKey(u.createdAt);
      if (usuariosPorBucket[key] !== undefined) usuariosPorBucket[key]++;
    });
    technicians.forEach((t) => {
      const key = getBucketKey(t.createdAt);
      if (tecnicosPorBucket[key] !== undefined) tecnicosPorBucket[key]++;
    });

    const usuarios = buckets.map((b) => ({ label: b.label, value: usuariosPorBucket[b.key] ?? 0 }));
    const tecnicos = buckets.map((b) => ({ label: b.label, value: tecnicosPorBucket[b.key] ?? 0 }));

    return { usuarios, tecnicos };
  }

  /**
   * Listar clientes (gerencial – tela CLIENTES).
   * search: busca em nome, email, document, phone. page/limit: paginação.
   */
  async getClients(options: { search?: string; page?: number; limit?: number } = {}) {
    const { search, page = 1, limit = 10 } = options;
    const skip = (page - 1) * limit;

    const where: any = { role: 'CLIENTE' };
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      where.OR = [
        { name: { contains: search.trim() } },
        { email: { contains: search.trim() } },
        { document: { contains: search.trim() } },
        { phone: { contains: search.trim() } },
        { city: { contains: search.trim() } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          document: true,
          phone: true,
          email: true,
          city: true,
          state: true,
          isVerified: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Detalhes do usuário/cliente (gerencial – Detalhes do Usuário).
   * Inclui endereço, solicitações (ServiceRequest com prestador) e contratos PMOC.
   */
  async getClientById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id, role: 'CLIENTE' },
      select: {
        id: true,
        name: true,
        document: true,
        email: true,
        phone: true,
        altPhone: true,
        photo: true,
        role: true,
        birthDate: true,
        isVerified: true,
        cep: true,
        address: true,
        number: true,
        complement: true,
        neighborhood: true,
        city: true,
        state: true,
        addressNickname: true,
        isActive: true,
        createdAt: true,
      },
    });
    if (!user) return null;

    const [solicitacoes, contratosPmoc] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where: { clientId: id },
        include: {
          technician: {
            select: { id: true, name: true, photo: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.pmocRequest.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      ...user,
      solicitacoes: solicitacoes.map((s) => ({
        id: s.id,
        ordemNumero: s.id.slice(0, 8),
        tipo: s.type,
        prestador: s.technician ? { id: s.technician.id, name: s.technician.name, photo: s.technician.photo } : null,
        servico: s.type,
        valor: s.price,
        status: s.status,
        scheduledDate: s.scheduledDate,
        createdAt: s.createdAt,
      })),
      contratosPmoc,
    };
  }

  /**
   * Ativar/desativar cliente (gerencial – toggle na tela de detalhes).
   */
  async updateClient(id: string, data: { isActive?: boolean }) {
    const user = await this.prisma.user.findUnique({
      where: { id, role: 'CLIENTE' },
    });
    if (!user) return null;
    if (data.isActive !== undefined) {
      await this.prisma.user.update({
        where: { id },
        data: { isActive: !!data.isActive },
      });
    }
    return this.getClientById(id);
  }

  /**
   * Listar técnicos (gerencial – tela TÉCNICOS).
   * search: busca em nome, email, document, phone. status: documentStatus (PENDING, APPROVED, REJECTED). active: true/false (Ativo/Desativado). page/limit: paginação.
   */
  async getTechnicians(options: {
    search?: string;
    status?: string;
    active?: boolean;
    page?: number;
    limit?: number;
  } = {}) {
    const { search, status, active, page = 1, limit = 10 } = options;
    const skip = (page - 1) * limit;

    const where: any = { role: 'TECNICO' };
    if (search && search.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { email: { contains: search.trim() } },
        { document: { contains: search.trim() } },
        { phone: { contains: search.trim() } },
        { companyName: { contains: search.trim() } },
      ];
    }
    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      where.documentStatus = status;
    }
    if (typeof active === 'boolean') {
      where.isActive = active;
    }

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          document: true,
          cnpj: true,
          phone: true,
          email: true,
          documentStatus: true,
          isVerified: true,
          companyName: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const data = rows.map((u) => ({
      ...u,
      status: u.isActive ? 'Ativo' : 'Desativado',
    }));

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Detalhes do técnico (gerencial – Detalhes do técnico).
   * Inclui endereço, isActive (toggle Ativo/Desativado) e solicitações (serviços realizados pelo técnico).
   */
  async getTechnicianById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id, role: 'TECNICO' },
      select: {
        id: true,
        name: true,
        document: true,
        cnpj: true,
        email: true,
        phone: true,
        altPhone: true,
        photo: true,
        role: true,
        birthDate: true,
        isVerified: true,
        documentStatus: true,
        companyName: true,
        tradingName: true,
        category: true,
        isActive: true,
        cep: true,
        address: true,
        number: true,
        complement: true,
        neighborhood: true,
        city: true,
        state: true,
        addressNickname: true,
        createdAt: true,
      },
    });
    if (!user) return null;

    const solicitacoes = await this.prisma.serviceRequest.findMany({
      where: { technicianId: id },
      include: {
        client: {
          select: { id: true, name: true, photo: true },
        },
      },
      orderBy: [{ finishedAt: 'desc' }, { scheduledDate: 'desc' }, { createdAt: 'desc' }],
    });

    return {
      ...user,
      solicitacoes: solicitacoes.map((s) => ({
        id: s.id,
        dataAtendimento: s.finishedAt ?? s.scheduledDate ?? s.createdAt,
        usuario: s.client ? { id: s.client.id, name: s.client.name, photo: s.client.photo } : null,
        servico: s.type,
        valor: s.price,
        status: s.status,
        scheduledDate: s.scheduledDate,
        finishedAt: s.finishedAt,
        createdAt: s.createdAt,
      })),
    };
  }

  /**
   * Cadastrar técnico (painel admin – botão CADASTRAR TÉCNICO).
   * Cria usuário com role TECNICO. Senha obrigatória (hash bcrypt).
   */
  async createTechnician(data: {
    name: string;
    document: string;
    email: string;
    phone: string;
    password: string;
    cep: string;
    address: string;
    number: string;
    neighborhood: string;
    city: string;
    state: string;
    complement?: string;
    companyName?: string;
    cnpj?: string;
    birthDate?: string;
  }) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: data.email }, { document: data.document }] },
    });
    if (existing) {
      throw new BadRequestException('E-mail ou CPF/CNPJ já cadastrado.');
    }
    const hashedPassword = await bcrypt.hash(data.password, 10);
    const user = await this.prisma.user.create({
      data: {
        role: 'TECNICO',
        name: data.name,
        document: data.document.replace(/\D/g, ''),
        email: data.email,
        phone: data.phone,
        password: hashedPassword,
        cep: data.cep,
        address: data.address,
        number: data.number,
        complement: data.complement ?? null,
        neighborhood: data.neighborhood,
        city: data.city,
        state: data.state,
        companyName: data.companyName ?? null,
        cnpj: data.cnpj ?? null,
        birthDate: data.birthDate ?? null,
        documentStatus: 'PENDING',
        isActive: true,
      },
    });
    return {
      message: 'Técnico cadastrado com sucesso.',
      id: user.id,
    };
  }

  /**
   * Atualizar técnico (painel admin – Detalhes do técnico: formulário + toggle Ativo/Desativado).
   */
  async updateTechnician(
    id: string,
    data: {
      name?: string;
      document?: string;
      email?: string;
      phone?: string;
      cep?: string;
      address?: string;
      number?: string;
      complement?: string;
      neighborhood?: string;
      city?: string;
      state?: string;
      isActive?: boolean;
      password?: string;
    },
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id, role: 'TECNICO' },
    });
    if (!existing) throw new NotFoundException('Técnico não encontrado.');

    if (data.email && data.email !== existing.email) {
      const dup = await this.prisma.user.findUnique({ where: { email: data.email } });
      if (dup) throw new BadRequestException('E-mail já cadastrado.');
    }
    if (data.document && data.document.replace(/\D/g, '') !== existing.document) {
      const dup = await this.prisma.user.findFirst({
        where: { document: data.document.replace(/\D/g, '') },
      });
      if (dup) throw new BadRequestException('CPF/CNPJ já cadastrado.');
    }

    const updateData: any = {
      name: data.name ?? undefined,
      document: data.document ? data.document.replace(/\D/g, '') : undefined,
      email: data.email ?? undefined,
      phone: data.phone ?? undefined,
      cep: data.cep ?? undefined,
      address: data.address ?? undefined,
      number: data.number ?? undefined,
      complement: data.complement ?? undefined,
      neighborhood: data.neighborhood ?? undefined,
      city: data.city ?? undefined,
      state: data.state ?? undefined,
      isActive: data.isActive ?? undefined,
    };
    if (data.password && data.password.trim()) {
      updateData.password = await bcrypt.hash(data.password, 10);
    }

    return this.prisma.user.update({
      where: { id },
      data: updateData,
    });
  }

  // Listar apenas técnicos PENDENTES (aprovação de documentos)
  async getPendingTechnicians() {
    return this.prisma.user.findMany({
      where: {
        role: 'TECNICO',
        documentStatus: 'PENDING',
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        cnpj: true,
        companyName: true,
        cnhUrl: true,
        residenceProofUrl: true,
        criminalRecordUrl: true,
        createdAt: true,
      },
    });
  }

  // 2. Aprovar Técnico
  async approveTechnician(userId: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { 
        documentStatus: 'APPROVED',
        isVerified: true // Libera o acesso no App
      },
    });
  }

  // 3. Reprovar Técnico (Exige motivo)
  async rejectTechnician(userId: string, reason: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        documentStatus: 'REJECTED',
        rejectionReason: reason,
      },
    });
  }

  // ========== SOLICITAÇÕES AVULSAS (ON DEMAND / AGENDADO) ==========

  /**
   * Lista de solicitações avulsas (ServiceRequest – não PMOC). Gerencial – tela Avulsas.
   */
  async getServiceRequests(options: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const { search, status, page = 1, limit = 10 } = options;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search && search.trim()) {
      where.OR = [
        { type: { contains: search.trim() } },
        { client: { name: { contains: search.trim() } } },
        { client: { email: { contains: search.trim() } } },
        { client: { document: { contains: search.trim() } } },
      ];
    }
    if (status && status.trim()) {
      where.status = status.trim();
    }

    const [rows, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        include: {
          client: { select: { id: true, name: true, email: true } },
          technician: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);

    const data = rows.map((s) => ({
      id: s.id,
      idCurto: s.id.slice(0, 8).padStart(8, '0'),
      dataAbertura: s.createdAt,
      cliente: s.client ? { id: s.client.id, name: s.client.name, email: s.client.email } : null,
      servico: s.type,
      status: s.status,
      prioridade: ['Aceito', 'Em Andamento'].includes(s.status) ? 'Alta' : 'Normal',
      valor: s.price ?? s.value ?? null,
      tecnico: s.technician ? { id: s.technician.id, name: s.technician.name } : null,
    }));

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Detalhes de uma solicitação avulsa (ServiceRequest) por ID.
   */
  async getServiceRequestById(id: string) {
    const s = await this.prisma.serviceRequest.findUnique({
      where: { id },
      include: {
        client: {
          select: {
            id: true,
            name: true,
            document: true,
            email: true,
            phone: true,
            cep: true,
            address: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
        technician: { select: { id: true, name: true, photo: true, phone: true } },
        serviceAddress: true,
        offers: { include: { technician: { select: { id: true, name: true, photo: true } } } },
        photos: true,
      },
    });
    if (!s) return null;
    return {
      ...s,
      idCurto: s.id.slice(0, 8).padStart(8, '0'),
      cliente: s.client,
      prestador: s.technician,
      enderecoServico: s.serviceAddress,
      orcamentos: s.offers,
      fotos: s.photos,
    };
  }

  // ========== PMOC GERENCIAL ==========

  /**
   * Lista de contratos PMOC (gerencial – tela CONTRATOS PMOC).
   * search: busca em companyName, cnpj, user name. status: Rascunho, Pendente, Aguardando Assinatura, Ativo. page/limit: paginação.
   */
  async getPmocContracts(options: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const { search, status, page = 1, limit = 10 } = options;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search && search.trim()) {
      where.OR = [
        { companyName: { contains: search.trim() } },
        { cnpj: { contains: search.trim() } },
        { user: { name: { contains: search.trim() } } },
      ];
    }
    if (status && status.trim()) {
      where.status = status.trim();
    }

    const [data, total] = await Promise.all([
      this.prisma.pmocRequest.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          offers: { where: { status: 'Aceito' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.pmocRequest.count({ where }),
    ]);

    const contracts = data.map((p) => {
      const acceptedOffer = p.offers[0];
      const valor = acceptedOffer?.price ?? null;
      const vencimento = p.contractDuration ?? null;
      return {
        id: p.id,
        contrato: p.id.slice(0, 8).padStart(8, '0'),
        usuario: p.user?.name ?? '-',
        plano: p.maintenanceType ?? p.contractDuration ?? 'Nome do plano',
        valor,
        vencimento,
        status: p.status,
        createdAt: p.createdAt,
        user: p.user,
      };
    });

    return {
      data: contracts,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Detalhes do PMOC (gerencial – Detalhes da solicitação).
   * Inclui dados do pedido, proposta (offers), equipamentos, cliente (user + endereço), agenda (appointments).
   */
  async getPmocContractById(id: string) {
    const pmoc = await this.prisma.pmocRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            document: true,
            email: true,
            phone: true,
            role: true,
            cep: true,
            address: true,
            number: true,
            complement: true,
            neighborhood: true,
            city: true,
            state: true,
          },
        },
        technician: { select: { id: true, name: true, photo: true } },
        equipments: true,
        photos: true,
        offers: { include: { technician: { select: { id: true, name: true, photo: true } } } },
        appointments: {
          include: {
            technician: { select: { id: true, name: true, photo: true } },
            photos: true,
          },
          orderBy: { scheduledAt: 'asc' },
        },
      },
    });
    if (!pmoc) return null;

    const acceptedOffer = pmoc.offers.find((o) => o.status === 'Aceito');
    const quantidadeEquipamentos = pmoc.equipments.reduce((sum, e) => sum + (e.quantity ?? 1), 0);

    return {
      ...pmoc,
      numero: pmoc.id.slice(0, 8).padStart(8, '0'),
      valorOrcamento: acceptedOffer?.price ?? null,
      quantidadeEquipamentos,
      proposta: pmoc.offers,
      cliente: pmoc.user,
      agenda: pmoc.appointments.map((a) => ({
        id: a.id,
        horario: a.scheduledAt,
        tecnico: a.technician,
        status: a.status,
        avaliacao: a.rating,
        observacao: a.observation,
        duracaoMinutos: a.durationMinutes,
        fotos: a.photos,
      })),
    };
  }

  /**
   * Lista agendamentos de um PMOC (aba Agenda).
   */
  async getPmocAppointments(pmocRequestId: string) {
    return this.prisma.pmocAppointment.findMany({
      where: { pmocRequestId },
      include: {
        technician: { select: { id: true, name: true, photo: true } },
        photos: true,
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  /**
   * Gerar agenda – criar agendamentos para o PMOC (dias e horários selecionados).
   */
  async createPmocAppointments(
    pmocRequestId: string,
    data: { technicianId: string; scheduledAt: string; durationMinutes?: number }[],
  ) {
    const pmoc = await this.prisma.pmocRequest.findUnique({ where: { id: pmocRequestId } });
    if (!pmoc) throw new NotFoundException('PMOC não encontrado.');
    const created = await this.prisma.pmocAppointment.createMany({
      data: data.map((d) => ({
        pmocRequestId,
        technicianId: d.technicianId,
        scheduledAt: new Date(d.scheduledAt),
        durationMinutes: d.durationMinutes ?? null,
        status: 'Pendente',
      })),
    });
    return { message: 'Agenda gerada.', count: created.count };
  }

  /**
   * Reagendamento – atualizar data/horário de um agendamento.
   */
  async updatePmocAppointment(
    appointmentId: string,
    data: { scheduledAt: string; durationMinutes?: number },
  ) {
    return this.prisma.pmocAppointment.update({
      where: { id: appointmentId },
      data: {
        scheduledAt: new Date(data.scheduledAt),
        durationMinutes: data.durationMinutes ?? undefined,
      },
    });
  }

  /**
   * Visualizar status – atualizar ou retornar detalhe do agendamento (status, observação, avaliação, fotos).
   */
  async getPmocAppointmentById(appointmentId: string) {
    return this.prisma.pmocAppointment.findUnique({
      where: { id: appointmentId },
      include: {
        technician: { select: { id: true, name: true, photo: true } },
        photos: true,
        pmocRequest: { select: { id: true, equipments: true } },
      },
    });
  }

  async updatePmocAppointmentStatus(
    appointmentId: string,
    data: { status?: string; observation?: string; rating?: number },
  ) {
    return this.prisma.pmocAppointment.update({
      where: { id: appointmentId },
      data: {
        status: data.status ?? undefined,
        observation: data.observation ?? undefined,
        rating: data.rating ?? undefined,
      },
    });
  }

  // ========== FINANCEIRO GERENCIAL ==========

  /**
   * Lista financeira (tela FINANCEIRO): Data, Usuário, Solicitação, Cod. OS, Valor total, Valor arrecadado, Estornar.
   * Filtros: data (dateFrom, dateTo), busca (nome do cliente). Ordenação e paginação.
   */
  async getFinancial(options: {
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'date' | 'user' | 'total' | 'collected';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  } = {}) {
    const {
      search,
      dateFrom,
      dateTo,
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      limit = 10,
    } = options;
    const skip = (page - 1) * limit;

    const where: any = {
      payment: { isNot: null },
    };

    if (search && search.trim()) {
      where.client = {
        OR: [
          { name: { contains: search.trim() } },
          { email: { contains: search.trim() } },
          { document: { contains: search.trim() } },
        ],
      };
    }

    if (dateFrom || dateTo) {
      const createdAt: any = {};
      if (dateFrom) createdAt.gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        createdAt.lte = end;
      }
      where.payment = { ...(where.payment as object), createdAt };
    }

    const orderByMap: any = {
      date: { payment: { createdAt: sortOrder } },
      user: { client: { name: sortOrder } },
      total: { price: sortOrder },
      collected: { payment: { amount: sortOrder } },
    };
    const orderBy = orderByMap[sortBy] ?? orderByMap.date;

    const [rows, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        include: {
          client: { select: { id: true, name: true } },
          payment: true,
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);

    const data = rows.map((s) => {
      const p = s.payment!;
      const valorTotal = s.price ?? s.value ?? 0;
      const valorArrecadado = p.refundedAt != null ? 0 : p.amount;
      const estornado = p.refundedAt != null;
      const codOs = s.invoiceNumber ?? `#${s.id.slice(0, 8).padStart(8, '0')}`;
      return {
        id: s.id,
        paymentId: p.id,
        data: p.createdAt,
        usuario: s.client?.name ?? '-',
        userId: s.clientId,
        solicitacao: s.type,
        codOs,
        valorTotal: Math.round(valorTotal * 100) / 100,
        valorArrecadado: Math.round(valorArrecadado * 100) / 100,
        estornado,
        podeEstornar: !estornado,
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Estornar pagamento (ação "Estornar" na tabela financeira). id = serviceId.
   */
  async refundPayment(serviceId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { serviceId },
    });
    if (!payment) throw new NotFoundException('Pagamento não encontrado para este serviço.');
    if (payment.refundedAt)
      throw new NotFoundException('Este pagamento já foi estornado.');

    return this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        refundedAt: new Date(),
        refundedBy: 'ADMIN',
      },
    });
  }

  /**
   * Exportar lista financeira (mesmos filtros) em CSV.
   */
  async getFinancialExport(options: {
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'date' | 'user' | 'total' | 'collected';
    sortOrder?: 'asc' | 'desc';
  } = {}) {
    const { search, dateFrom, dateTo, sortBy = 'date', sortOrder = 'desc' } = options;

    const where: any = { payment: { isNot: null } };
    if (search && search.trim()) {
      where.client = {
        OR: [
          { name: { contains: search.trim() } },
          { email: { contains: search.trim() } },
          { document: { contains: search.trim() } },
        ],
      };
    }
    if (dateFrom || dateTo) {
      where.payment = {
        isNot: null,
        createdAt: {
          ...(dateFrom && { gte: new Date(dateFrom) }),
          ...(dateTo && {
            lte: (() => {
              const end = new Date(dateTo);
              end.setHours(23, 59, 59, 999);
              return end;
            })(),
          }),
        },
      };
    }

    const orderByMap: any = {
      date: { payment: { createdAt: sortOrder } },
      user: { client: { name: sortOrder } },
      total: { price: sortOrder },
      collected: { payment: { amount: sortOrder } },
    };

    const rows = await this.prisma.serviceRequest.findMany({
      where,
      include: {
        client: { select: { name: true } },
        payment: true,
      },
      orderBy: orderByMap[sortBy] ?? orderByMap.date,
      take: 10000,
    });

    const lines: string[] = [
      'Data;Usuário;Solicitação;Cod. OS;Valor total;Valor arrecadado;Estornado',
    ];
    for (const s of rows) {
      const p = s.payment!;
      const valorTotal = s.price ?? s.value ?? 0;
      const valorArrecadado = p.refundedAt != null ? 0 : p.amount;
      const codOs = s.invoiceNumber ?? `#${s.id.slice(0, 8).padStart(8, '0')}`;
      const dataStr = p.createdAt.toISOString().slice(0, 10);
      const totalStr = Number(valorTotal).toFixed(2).replace('.', ',');
      const arrecStr = Number(valorArrecadado).toFixed(2).replace('.', ',');
      lines.push(
        [
          dataStr,
          (s.client?.name ?? '-').replace(/;/g, ','),
          s.type,
          codOs,
          totalStr,
          arrecStr,
          p.refundedAt ? 'Sim' : 'Não',
        ].join(';'),
      );
    }
    return { csv: lines.join('\r\n'), filename: `financeiro_${new Date().toISOString().slice(0, 10)}.csv` };
  }

  // ========== Tipos de Serviço (Tabela GetAR – web gerencial) ==========

  /** Lista todos os tipos de serviço (para o painel e para o app). */
  async getServiceTypes(includeInactive = true) {
    return this.prisma.serviceType.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Detalhe de um tipo de serviço. */
  async getServiceTypeById(id: string) {
    const st = await this.prisma.serviceType.findUnique({ where: { id } });
    if (!st) throw new NotFoundException('Tipo de serviço não encontrado.');
    return st;
  }

  /** Criar tipo de serviço (valor base, tempo estimado). */
  async createServiceType(data: { name: string; basePrice: number; estimatedMinutes?: number }) {
    if (!data.name?.trim()) throw new BadRequestException('Nome é obrigatório.');
    if (data.basePrice == null || data.basePrice < 0) throw new BadRequestException('Valor base deve ser >= 0.');
    return this.prisma.serviceType.create({
      data: {
        name: data.name.trim(),
        basePrice: Number(data.basePrice),
        estimatedMinutes: data.estimatedMinutes != null ? Number(data.estimatedMinutes) : null,
        isActive: true,
      },
    });
  }

  /** Atualizar tipo de serviço (nome, valor base, tempo, ativo). */
  async updateServiceType(
    id: string,
    data: { name?: string; basePrice?: number; estimatedMinutes?: number; isActive?: boolean },
  ) {
    await this.getServiceTypeById(id);
    const payload: any = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.basePrice !== undefined) {
      if (data.basePrice < 0) throw new BadRequestException('Valor base deve ser >= 0.');
      payload.basePrice = Number(data.basePrice);
    }
    if (data.estimatedMinutes !== undefined) payload.estimatedMinutes = data.estimatedMinutes == null ? null : Number(data.estimatedMinutes);
    if (data.isActive !== undefined) payload.isActive = !!data.isActive;
    return this.prisma.serviceType.update({
      where: { id },
      data: payload,
    });
  }
}