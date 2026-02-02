import { Controller, Get, Post, Patch, Param, Body, Query, NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';

@ApiTags('👮 PAINEL ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({
    summary: 'Dashboard – KPIs: Total de Usuários, Pedidos priorizados, Total de solicitações, Faturamento',
  })
  async getDashboard() {
    return this.adminService.getDashboard();
  }

  @Get('dashboard/trends')
  @ApiOperation({ summary: 'Gráficos de tendência (Usuários e Técnicos). Filtro: Dia, Semana, Mês, Ano' })
  @ApiQuery({ name: 'period', required: false, enum: ['day', 'week', 'month', 'year'] })
  async getDashboardTrends(@Query('period') period?: 'day' | 'week' | 'month' | 'year') {
    return this.adminService.getDashboardTrends(period ?? 'month');
  }

  @Get('clients')
  @ApiOperation({ summary: 'Listar clientes (busca, paginação)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getClients(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getClients({
      search,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('clients/:id')
  @ApiOperation({ summary: 'Detalhes do usuário/cliente (endereço, solicitações, contratos PMOC)' })
  async getClientById(@Param('id') id: string) {
    const client = await this.adminService.getClientById(id);
    if (!client) throw new NotFoundException('Cliente não encontrado.');
    return client;
  }

  @Get('technicians')
  @ApiOperation({ summary: 'Listar técnicos (busca, status doc, ativo/desativado, paginação)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false, description: 'PENDING | APPROVED | REJECTED' })
  @ApiQuery({ name: 'active', required: false, description: 'true | false (Ativo/Desativado)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getTechnicians(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('active') active?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getTechnicians({
      search,
      status,
      active: active === 'true' ? true : active === 'false' ? false : undefined,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('technicians/pending')
  @ApiOperation({ summary: 'Listar técnicos aguardando aprovação' })
  async listPending() {
    return this.adminService.getPendingTechnicians();
  }

  @Post('technicians')
  @ApiOperation({ summary: 'Cadastrar técnico (nome, documento, email, telefone, senha, endereço)' })
  async createTechnician(
    @Body()
    body: {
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
    },
  ) {
    return this.adminService.createTechnician(body);
  }

  @Get('technicians/:id')
  @ApiOperation({ summary: 'Detalhes do técnico (endereço, isActive, solicitações realizadas)' })
  async getTechnicianById(@Param('id') id: string) {
    const technician = await this.adminService.getTechnicianById(id);
    if (!technician) throw new NotFoundException('Técnico não encontrado.');
    return technician;
  }

  @Patch('technicians/approve/:id')
  @ApiOperation({ summary: 'Aprovar documentos do técnico' })
  async approve(@Param('id') id: string) {
    return this.adminService.approveTechnician(id);
  }

  @Patch('technicians/reject/:id')
  @ApiOperation({ summary: 'Reprovar documentos (enviar motivo no body)' })
  async reject(@Param('id') id: string, @Body('reason') reason: string) {
    return this.adminService.rejectTechnician(id, reason);
  }

  @Patch('technicians/:id')
  @ApiOperation({ summary: 'Atualizar técnico (Meus dados, Endereço, toggle Ativo/Desativado, alterar senha)' })
  async updateTechnician(
    @Param('id') id: string,
    @Body()
    body: {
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
    return this.adminService.updateTechnician(id, body);
  }

  // ========== PMOC GERENCIAL ==========

  @Get('pmoc/contracts')
  @ApiOperation({ summary: 'Lista de contratos PMOC (busca, status, paginação)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getPmocContracts(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getPmocContracts({
      search,
      status,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('pmoc/contracts/:id')
  @ApiOperation({ summary: 'Detalhes do PMOC (proposta, equipamentos, cliente, agenda)' })
  async getPmocContractById(@Param('id') id: string) {
    const pmoc = await this.adminService.getPmocContractById(id);
    if (!pmoc) throw new NotFoundException('Contrato PMOC não encontrado.');
    return pmoc;
  }

  @Get('pmoc/contracts/:id/appointments')
  @ApiOperation({ summary: 'Lista agendamentos do PMOC (aba Agenda)' })
  async getPmocAppointments(@Param('id') id: string) {
    return this.adminService.getPmocAppointments(id);
  }

  @Post('pmoc/contracts/:id/appointments')
  @ApiOperation({ summary: 'Gerar agenda – criar agendamentos (dias/horários)' })
  async createPmocAppointments(
    @Param('id') id: string,
    @Body()
    body: { appointments: { technicianId: string; scheduledAt: string; durationMinutes?: number }[] },
  ) {
    return this.adminService.createPmocAppointments(id, body.appointments ?? []);
  }

  @Get('pmoc/appointments/:id')
  @ApiOperation({ summary: 'Visualizar status do agendamento (detalhe)' })
  async getPmocAppointmentById(@Param('id') id: string) {
    const app = await this.adminService.getPmocAppointmentById(id);
    if (!app) throw new NotFoundException('Agendamento não encontrado.');
    return app;
  }

  // ========== FINANCEIRO GERENCIAL ==========

  @Get('financial/export')
  @ApiOperation({ summary: 'Exportar lista financeira (CSV) com os mesmos filtros' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'dateFrom', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'dateTo', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['date', 'user', 'total', 'collected'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  async getFinancialExport(
    @Query('search') search?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('sortBy') sortBy?: 'date' | 'user' | 'total' | 'collected',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.getFinancialExport({
      search,
      dateFrom,
      dateTo,
      sortBy,
      sortOrder,
    });
  }

  @Get('financial')
  @ApiOperation({ summary: 'Lista financeira: Data, Usuário, Solicitação, Cod. OS, Valor total, Valor arrecadado, Estornar' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'dateFrom', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'dateTo', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['date', 'user', 'total', 'collected'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getFinancial(
    @Query('search') search?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('sortBy') sortBy?: 'date' | 'user' | 'total' | 'collected',
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getFinancial({
      search,
      dateFrom,
      dateTo,
      sortBy,
      sortOrder,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Patch('financial/:id/refund')
  @ApiOperation({ summary: 'Estornar pagamento (id = serviceId da linha)' })
  async refundPayment(@Param('id') id: string) {
    return this.adminService.refundPayment(id);
  }

  @Patch('pmoc/appointments/:id')
  @ApiOperation({ summary: 'Reagendamento ou atualizar status/observação/avaliação' })
  async updatePmocAppointment(
    @Param('id') id: string,
    @Body()
    body: {
      scheduledAt?: string;
      durationMinutes?: number;
      status?: string;
      observation?: string;
      rating?: number;
    },
  ) {
    if (body.scheduledAt != null) {
      return this.adminService.updatePmocAppointment(id, {
        scheduledAt: body.scheduledAt,
        durationMinutes: body.durationMinutes,
      });
    }
    return this.adminService.updatePmocAppointmentStatus(id, {
      status: body.status,
      observation: body.observation,
      rating: body.rating,
    });
  }
}