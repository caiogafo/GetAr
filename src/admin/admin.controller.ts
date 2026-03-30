import { Controller, Get, Post, Patch, Param, Body, Query, NotFoundException, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service';
import { ApiTags, ApiOperation, ApiQuery, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import {
  CreateTechnicianDto,
  UpdateTechnicianDto,
  RejectTechnicianDto,
  CreatePmocAppointmentsDto,
  UpdatePmocAppointmentDto,
  CreateServiceTypeDto,
  UpdateServiceTypeDto,
} from '../common/dto/admin.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { AdminGuard } from './admin.guard';

@ApiTags('👮 PAINEL ADMIN')
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({
    summary: 'Dashboard – KPIs: Total de Usuários, Pedidos priorizados, Total de solicitações, Faturamento',
    description:
      'Visão consolidada para o painel administrativo: totais e indicadores principais. Requer JWT com role ADMIN.',
  })
  async getDashboard() {
    return this.adminService.getDashboard();
  }

  @Get('dashboard/trends')
  @ApiOperation({
    summary: 'Gráficos de tendência (Usuários e Técnicos). Filtro: Dia, Semana, Mês, Ano',
    description: 'Query opcional `period`: day | week | month | year. Série temporal para gráficos no admin.',
  })
  @ApiQuery({ name: 'period', required: false, enum: ['day', 'week', 'month', 'year'] })
  async getDashboardTrends(@Query('period') period?: 'day' | 'week' | 'month' | 'year') {
    return this.adminService.getDashboardTrends(period ?? 'month');
  }

  @Get('clients')
  @ApiOperation({
    summary: 'Listar clientes (busca, paginação)',
    description: 'Lista usuários com perfil de cliente. Parâmetros: `search`, `page`, `limit`.',
  })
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
  @ApiOperation({
    summary: 'Detalhes do usuário/cliente (endereço, solicitações, contratos PMOC)',
    description: 'Ficha completa do cliente para suporte e gestão: dados cadastrais, endereços, histórico e PMOC vinculados.',
  })
  async getClientById(@Param('id') id: string) {
    const client = await this.adminService.getClientById(id);
    if (!client) throw new NotFoundException('Cliente não encontrado.');
    return client;
  }

  @Patch('clients/:id')
  @ApiOperation({
    summary: 'Atualizar cliente (toggle Ativo/Desativado)',
    description: 'Body com `isActive` boolean para bloquear ou liberar acesso do cliente à plataforma.',
  })
  @ApiBody({ schema: { type: 'object', properties: { isActive: { type: 'boolean' } } } })
  async updateClient(@Param('id') id: string, @Body() body: { isActive?: boolean }) {
    const client = await this.adminService.updateClient(id, body);
    if (!client) throw new NotFoundException('Cliente não encontrado.');
    return client;
  }

  @Get('technicians')
  @ApiOperation({
    summary: 'Listar técnicos (busca, status doc, ativo/desativado, paginação)',
    description: 'Filtros: `search`, `status` (PENDING | APPROVED | REJECTED), `active` (true/false), `page`, `limit`.',
  })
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
  @ApiOperation({
    summary: 'Listar técnicos aguardando aprovação',
    description: 'Fila de documentação pendente de análise (aprovar ou reprovar em rotas dedicadas).',
  })
  async listPending() {
    return this.adminService.getPendingTechnicians();
  }

  @Post('technicians')
  @ApiOperation({
    summary: 'Cadastrar técnico (nome, documento, email, telefone, senha, endereço)',
    description: 'Criação manual de técnico pelo admin. Body conforme `CreateTechnicianDto`.',
  })
  @ApiBody({ type: CreateTechnicianDto })
  async createTechnician(@Body() body: CreateTechnicianDto) {
    return this.adminService.createTechnician(body);
  }

  @Get('technicians/:id')
  @ApiOperation({
    summary: 'Detalhes do técnico (endereço, isActive, solicitações realizadas)',
    description: 'Ficha do técnico com endereço, status de documentos, flag ativo e histórico de solicitações.',
  })
  async getTechnicianById(@Param('id') id: string) {
    const technician = await this.adminService.getTechnicianById(id);
    if (!technician) throw new NotFoundException('Técnico não encontrado.');
    return technician;
  }

  @Patch('technicians/approve/:id')
  @ApiOperation({
    summary: 'Aprovar documentos do técnico',
    description: 'Marca documentação como aprovada, liberando o técnico para operar conforme regras de negócio.',
  })
  async approve(@Param('id') id: string) {
    return this.adminService.approveTechnician(id);
  }

  @Patch('technicians/reject/:id')
  @ApiOperation({
    summary: 'Reprovar documentos (enviar motivo no body)',
    description: 'Reprova com motivo obrigatório (`RejectTechnicianDto`). O técnico pode corrigir e reenviar.',
  })
  @ApiBody({ type: RejectTechnicianDto })
  async reject(@Param('id') id: string, @Body() body: RejectTechnicianDto) {
    return this.adminService.rejectTechnician(id, body.reason);
  }

  @Patch('technicians/:id')
  @ApiOperation({
    summary: 'Atualizar técnico (Meus dados, Endereço, toggle Ativo/Desativado, alterar senha)',
    description: 'Atualização administrativa completa. Body conforme `UpdateTechnicianDto`.',
  })
  @ApiBody({ type: UpdateTechnicianDto })
  async updateTechnician(@Param('id') id: string, @Body() body: UpdateTechnicianDto) {
    return this.adminService.updateTechnician(id, body);
  }

  // ========== SOLICITAÇÕES AVULSAS ==========

  @Get('requests/avulsas')
  @ApiOperation({
    summary: 'Lista de solicitações avulsas (busca, status, paginação)',
    description: 'Pedidos de serviço avulsos (não PMOC) com filtros `search`, `status`, `page`, `limit`.',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getServiceRequests(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.getServiceRequests({
      search,
      status,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('requests/avulsas/:id')
  @ApiOperation({
    summary: 'Detalhes de uma solicitação avulsa',
    description: 'Detalhamento completo de um pedido para auditoria e suporte (cliente, técnico, status, valores).',
  })
  async getServiceRequestById(@Param('id') id: string) {
    const request = await this.adminService.getServiceRequestById(id);
    if (!request) throw new NotFoundException('Solicitação não encontrada.');
    return request;
  }

  // ========== PMOC GERENCIAL ==========

  @Get('pmoc/contracts')
  @ApiOperation({
    summary: 'Lista de contratos PMOC (busca, status, paginação)',
    description: 'Listagem gerencial de contratos PMOC com os mesmos padrões de filtro dos demais relatórios.',
  })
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
  @ApiOperation({
    summary: 'Detalhes do PMOC (proposta, equipamentos, cliente, agenda)',
    description: 'Visão 360° do contrato: propostas aceitas, equipamentos, dados do cliente e vínculos de agenda.',
  })
  async getPmocContractById(@Param('id') id: string) {
    const pmoc = await this.adminService.getPmocContractById(id);
    if (!pmoc) throw new NotFoundException('Contrato PMOC não encontrado.');
    return pmoc;
  }

  @Get('pmoc/contracts/:id/appointments')
  @ApiOperation({
    summary: 'Lista agendamentos do PMOC (aba Agenda)',
    description: 'Todos os agendamentos vinculados ao contrato PMOC informado.',
  })
  async getPmocAppointments(@Param('id') id: string) {
    return this.adminService.getPmocAppointments(id);
  }

  @Post('pmoc/contracts/:id/appointments')
  @ApiOperation({
    summary: 'Gerar agenda – criar agendamentos (dias/horários)',
    description: 'Body com array `appointments` conforme `CreatePmocAppointmentsDto` para gerar visitas/manutenções.',
  })
  @ApiBody({ type: CreatePmocAppointmentsDto })
  async createPmocAppointments(@Param('id') id: string, @Body() body: CreatePmocAppointmentsDto) {
    return this.adminService.createPmocAppointments(id, body.appointments ?? []);
  }

  @Get('pmoc/appointments/:id')
  @ApiOperation({
    summary: 'Visualizar status do agendamento (detalhe)',
    description: 'Detalhe de um agendamento PMOC isolado (status, observações, horários).',
  })
  async getPmocAppointmentById(@Param('id') id: string) {
    const app = await this.adminService.getPmocAppointmentById(id);
    if (!app) throw new NotFoundException('Agendamento não encontrado.');
    return app;
  }

  // ========== FINANCEIRO GERENCIAL ==========

  @Get('financial/export')
  @ApiOperation({
    summary: 'Exportar lista financeira (CSV) com os mesmos filtros',
    description: 'Download CSV com período, busca e ordenação alinhados à lista financeira (`search`, `dateFrom`, `dateTo`, `sortBy`, `sortOrder`).',
  })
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
  @ApiOperation({
    summary: 'Lista financeira: Data, Usuário, Solicitação, Cod. OS, Valor total, Valor arrecadado, Estornar',
    description: 'Relatório paginado de movimentações financeiras com filtros de data e ordenação. Use `PATCH .../refund` para estorno por serviço.',
  })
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
  @ApiOperation({
    summary: 'Estornar pagamento (id = serviceId da linha)',
    description: 'O `:id` é o identificador do serviço (`serviceId`) exibido na linha financeira. Integra com gateway conforme implementação.',
  })
  async refundPayment(@Param('id') id: string) {
    return this.adminService.refundPayment(id);
  }

  // ========== Tipos de Serviço (Tabela GetAR – Serviço Imediato) ==========

  @Get('service-types')
  @ApiOperation({
    summary: 'Listar tipos de serviço (tabela GetAR). Query: includeInactive=false para só ativos',
    description: 'Catálogo administrativo de tipos (nome, valor base, tempo). `includeInactive=false` retorna só itens ativos.',
  })
  @ApiQuery({ name: 'includeInactive', required: false, description: 'true = todos, false = só ativos' })
  async getServiceTypes(@Query('includeInactive') includeInactive?: string) {
    return this.adminService.getServiceTypes(includeInactive !== 'false');
  }

  @Get('service-types/:id')
  @ApiOperation({
    summary: 'Detalhe de um tipo de serviço',
    description: 'Um registro da tabela GetAR por ID (edição e conferência de preços base).',
  })
  async getServiceTypeById(@Param('id') id: string) {
    return this.adminService.getServiceTypeById(id);
  }

  @Post('service-types')
  @ApiOperation({
    summary: 'Criar tipo de serviço (nome, valor base, tempo estimado)',
    description: 'Inclusão de novo tipo usado no fluxo On Demand e orçamentos. Body: `CreateServiceTypeDto`.',
  })
  @ApiBody({ type: CreateServiceTypeDto })
  async createServiceType(@Body() body: CreateServiceTypeDto) {
    return this.adminService.createServiceType(body);
  }

  @Patch('service-types/:id')
  @ApiOperation({
    summary: 'Editar tipo de serviço (nome, valor base, tempo, ativo)',
    description: 'Atualização parcial ou total. Body: `UpdateServiceTypeDto`.',
  })
  @ApiBody({ type: UpdateServiceTypeDto })
  async updateServiceType(@Param('id') id: string, @Body() body: UpdateServiceTypeDto) {
    return this.adminService.updateServiceType(id, body);
  }

  @Patch('pmoc/appointments/:id')
  @ApiOperation({
    summary: 'Reagendamento ou atualizar status/observação/avaliação',
    description:
      'Se enviar `scheduledAt`, reagenda (com `durationMinutes` opcional). Caso contrário atualiza `status`, `observation` e `rating` conforme `UpdatePmocAppointmentDto`.',
  })
  @ApiBody({ type: UpdatePmocAppointmentDto })
  async updatePmocAppointment(@Param('id') id: string, @Body() body: UpdatePmocAppointmentDto) {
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