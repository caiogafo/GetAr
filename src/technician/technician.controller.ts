import { Controller, Get, Patch, Param, Body, Query, HttpException, HttpStatus, UseInterceptors, UploadedFiles, UseGuards } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { TechnicianService } from './technician.service';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { multerOptionsMultiple } from '../config/multer';

@ApiTags('👷 MOBILE - TÉCNICOS')
@Controller('mobile/technicians')
export class TechnicianController {
  constructor(
    private readonly technicianService: TechnicianService,
    private readonly prisma: PrismaService 
  ) {}

  @Get('categories')
  @ApiOperation({
    summary: 'Listar categorias para técnico (tela Bem-vindo) - Pintar, Manutenção',
    description: 'Categorias fixas/cadastradas para o onboarding do técnico (primeiro acesso).',
  })
  getCategories() {
    return this.technicianService.getCategories();
  }

  @Get('first-access/:userId')
  @ApiOperation({
    summary: 'Obter dados do primeiro acesso do técnico (categoria, descrição, portfólio)',
    description: 'Carrega estado salvo do wizard “Bem-vindo” para edição ou retomada.',
  })
  async getFirstAccessProfile(@Param('userId') userId: string) {
    return this.technicianService.getFirstAccessProfile(userId);
  }

  @Patch('first-access/:userId')
  @ApiOperation({
    summary:
      'Salvar primeiro acesso (Bem-vindo) - categoria, descrição, até 5 fotos. Aceita JSON ou multipart (campo portfolio = mesmo upload da foto de perfil).',
    description:
      'Envie até 5 arquivos no campo `portfolio` ou `portfolioUrls` já hospedadas. Requer AWS configurada se upload for para S3.',
  })
  @ApiConsumes('application/json', 'multipart/form-data')
  @UseInterceptors(FilesInterceptor('portfolio', 5, multerOptionsMultiple))
  async saveFirstAccess(
    @Param('userId') userId: string,
    @Body()
    body: {
      category?: string;
      workDescription?: string;
      portfolioUrls?: string[];
    },
    @UploadedFiles() portfolioFiles?: Express.Multer.File[],
  ) {
    try {
      const category = body.category;
      const workDescription = body.workDescription;

      let portfolioUrls: string[] = body.portfolioUrls ?? [];

      if (portfolioFiles && portfolioFiles.length > 0) {
        const mapped = portfolioFiles.map((f: any) => f.location || f.filename || null);

        // Verifica se algum arquivo foi recebido mas não gerou URL (falha no upload para o storage)
        const failedUploads = mapped.filter((url) => url == null);
        if (failedUploads.length > 0) {
          throw new Error(
            `Falha no upload de ${failedUploads.length} foto(s) para o storage. ` +
            `Verifique as credenciais AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY e AWS_BUCKET_NAME no .env.`,
          );
        }

        portfolioUrls = mapped as string[];
      }

      return await this.technicianService.saveFirstAccess(userId, {
        category: category ?? '',
        workDescription,
        portfolioUrls,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erro ao salvar primeiro acesso.';
      throw new HttpException(message, HttpStatus.BAD_REQUEST);
    }
  }

  @Get('dashboard/:userId')
  @ApiOperation({
    summary: 'Dashboard Home técnico - orçamentos pendentes, agendados, finalizados no mês',
    description: 'KPIs da home do app técnico: contadores do mês corrente e resumo operacional.',
  })
  async getDashboard(@Param('userId') userId: string) {
    return this.technicianService.getDashboard(userId);
  }

  @Get('services/orcamentos')
  @ApiOperation({
    summary: 'Lista de serviços disponíveis para orçamento (tela Lista - aba Orçamentos)',
    description: 'Obrigatório `technicianId`. Opcional `lat`/`lng` para ordenar ou filtrar por proximidade.',
  })
  async getAvailableServicesList(
    @Query('technicianId') technicianId: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    const techLat = lat != null ? Number(lat) : undefined;
    const techLng = lng != null ? Number(lng) : undefined;
    return this.technicianService.getAvailableServicesForList(technicianId, techLat, techLng);
  }

  @Get('services/agendados')
  @ApiOperation({
    summary: 'Serviços agendados do técnico (tela Lista - aba Agendados)',
    description: 'Query `technicianId` obrigatória. Retorna serviços com data/hora confirmada.',
  })
  async getScheduledServices(@Query('technicianId') technicianId: string) {
    return this.technicianService.getScheduledServicesForTechnician(technicianId);
  }

  @Get('services/finalizados')
  @ApiOperation({
    summary: 'Serviços finalizados do técnico (tela Lista - cards Finalizado)',
    description: 'Histórico recente de concluídos para o técnico informado.',
  })
  async getCompletedServices(@Query('technicianId') technicianId: string) {
    return this.technicianService.getCompletedServicesForTechnician(technicianId);
  }

  @Get('activity/summary')
  @ApiOperation({
    summary: 'Atividades/pedidos – aba Serviços: ganhos do mês (brutos/líquidos) + meus últimos serviços',
    description: 'Parâmetros `month` e `year` definem o período; padrão mês atual.',
  })
  async getActivitySummary(
    @Query('technicianId') technicianId: string,
    @Query('month') month: string,
    @Query('year') year: string,
  ) {
    const m = month ? parseInt(month, 10) : new Date().getMonth() + 1;
    const y = year ? parseInt(year, 10) : new Date().getFullYear();
    return this.technicianService.getActivitySummary(technicianId, m, y);
  }

  @Get('activity/encerrados')
  @ApiOperation({
    summary: 'Atividades/pedidos – aba Encerrados: serviços concluídos com filtro período + total ganhos',
    description: 'Filtro opcional `month`/`year`; sem filtro usa comportamento padrão do serviço.',
  })
  async getClosedServices(
    @Query('technicianId') technicianId: string,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const opts =
      month != null && year != null
        ? { month: parseInt(month, 10), year: parseInt(year, 10) }
        : undefined;
    return this.technicianService.getClosedServicesWithEarnings(technicianId, opts);
  }

  @Get('activity/historico')
  @ApiOperation({
    summary:
      'Atividades/pedidos – aba Histórico: serviços com displayStatus (Aberto, Cancelado, Recusado, Finalizado)',
    description: 'Query `limit` opcional (padrão 50). Lista mista de status para linha do tempo.',
  })
  async getActivityHistory(
    @Query('technicianId') technicianId: string,
    @Query('limit') limit?: string,
  ) {
    const l = limit ? parseInt(limit, 10) : 50;
    return this.technicianService.getActivityHistory(technicianId, l);
  }

  @Get('available-on-map')
  @ApiOperation({
    summary:
      'Serviços disponíveis no mapa (só na área visível). Use viewport (swLat, swLng, neLat, neLng) ou centro+raio.',
    description:
      'Ou retângulo (`swLat`, `swLng`, `neLat`, `neLng`) ou círculo (`lat`, `lng`, `radiusKm`). Sempre informe `technicianId`.',
  })
  async getAvailableOnMap(
    @Query('technicianId') technicianId: string,
    @Query('swLat') swLat?: string,
    @Query('swLng') swLng?: string,
    @Query('neLat') neLat?: string,
    @Query('neLng') neLng?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
  ) {
    const hasViewport =
      swLat != null && swLng != null && neLat != null && neLng != null;
    const opts = hasViewport
      ? {
          viewport: {
            swLat: Number(swLat),
            swLng: Number(swLng),
            neLat: Number(neLat),
            neLng: Number(neLng),
          },
        }
      : lat != null && lng != null && radiusKm != null
        ? { lat: Number(lat), lng: Number(lng), radiusKm: Number(radiusKm) }
        : undefined;
    return this.technicianService.getAvailableServicesOnMap(technicianId, opts);
  }

  @Get(':id/public-profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Perfil público do técnico — avaliações, total de serviços, estrelas',
    description: 'Visão que o cliente vê ao escolher técnico: média de estrelas, contagem e comentários.',
  })
  async getPublicProfile(@Param('id') id: string) {
    try {
      return await this.technicianService.getPublicProfile(id);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erro ao buscar perfil.';
      throw new HttpException(message, HttpStatus.NOT_FOUND);
    }
  }

  @Get('nearby')
  @ApiOperation({
    summary: 'Listar técnicos próximos (com lat/long)',
    description: 'Implementação atual pode retornar lista genérica — validar query params no serviço.',
  })
  async getNearby() {
    return this.technicianService.getNearbyTechs();
  }

  @Patch('update-company/:userId')
  @ApiOperation({
    summary: 'Atualizar dados PJ/MEI (Tela de Cadastro)',
    description: 'Persiste CNPJ, razão social, nome fantasia e representante legal sem alterar status de documentos.',
  })
  async updateCompanyData(
    @Param('userId') userId: string,
    @Body() data: { 
      cnpj: string; 
      companyName: string; 
      tradingName?: string; 
      companyType?: string;
      legalRepName?: string;
      legalRepCpf?: string;
    }
  ) {
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...data,
          // Não muda status ainda, só salva os dados
        }
      });
    } catch (error) {
      throw new HttpException('Erro ao salvar dados da empresa.', HttpStatus.BAD_REQUEST);
    }
  }

  @Patch('upload-docs/:userId')
  @ApiOperation({
    summary: 'Enviar links dos documentos (CNH, etc) e enviar para análise',
    description:
      'Body com URLs já hospedadas (`cnhUrl`, `residenceUrl`, `criminalUrl`, `logoUrl`). Define `documentStatus` para PENDING para fila do admin.',
  })
  async uploadDocs(
    @Param('userId') userId: string,
    @Body() data: { 
      cnhUrl: string; 
      residenceUrl: string; 
      criminalUrl: string; 
      logoUrl?: string 
    }
  ) {
    try {
      // Salva as URLs e muda o status para PENDING (para o admin ver)
      return await this.prisma.user.update({
        where: { id: userId },
        data: {
          cnhUrl: data.cnhUrl,
          residenceProofUrl: data.residenceUrl,
          criminalRecordUrl: data.criminalUrl,
          logoUrl: data.logoUrl,
          documentStatus: 'PENDING' // <--- Aqui trava o usuário até o admin aprovar
        }
      });
    } catch (error) {
      throw new HttpException('Erro ao salvar documentos.', HttpStatus.BAD_REQUEST);
    }
  }
}