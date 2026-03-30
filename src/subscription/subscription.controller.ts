import { Controller, Get, Post, Body, Param, Query, Patch, UseGuards, Req } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { SubscriptionGuard, RequirePlan } from '../common/guards/subscription.guard';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma.service';
import { Request } from 'express';

@ApiTags('📱 MOBILE - PLANOS')
@Controller('mobile')
export class SubscriptionController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  @Get('plans')
  @ApiOperation({
    summary: 'Listar planos disponíveis (Básico, Business)',
    description: 'Query opcional `role` para filtrar planos por perfil (cliente/técnico) quando aplicável.',
  })
  async getPlans(@Query('role') role?: string) {
    return this.subscriptionService.getPlans(role);
  }

  @Post('subscribe')
  @ApiOperation({
    summary: 'Assinar um plano',
    description: 'Body: `userId`, `planId`, opcional `autoRenew`. Cria ou renova vínculo de assinatura.',
  })
  async subscribe(@Body() body: { userId: string; planId: string; autoRenew?: boolean }) {
    return this.subscriptionService.subscribe(body);
  }

  @Get('subscription/:userId')
  @ApiOperation({
    summary: 'Ver meu plano e histórico de assinaturas (com validação automática de expiração)',
    description: 'Retorna plano ativo, datas e histórico; expirações são validadas no serviço.',
  })
  async getMySubscription(@Param('userId') userId: string) {
    return this.subscriptionService.getMySubscription(userId);
  }

  @Patch('subscription/:id')
  @ApiOperation({
    summary: 'Atualizar assinatura (autoRenew, status)',
    description: 'Atualização parcial da assinatura pelo ID do registro de assinatura.',
  })
  async updateSubscription(
    @Param('id') id: string,
    @Body() body: { autoRenew?: boolean; status?: string },
  ) {
    return this.subscriptionService.updateSubscription(id, body);
  }

  @Patch('subscription/:id/cancel')
  @ApiOperation({
    summary: 'Cancelar assinatura',
    description: 'Cancela a renovação automática ou encerra o plano conforme regra de negócio implementada.',
  })
  async cancelSubscription(@Param('id') id: string) {
    return this.subscriptionService.cancelSubscription(id);
  }

  @Patch('subscription/:id/change-plan')
  @ApiOperation({
    summary: 'Alterar plano da assinatura',
    description: 'Body com `planId` do novo plano. Migra features e cobrança conforme serviço.',
  })
  async changePlan(
    @Param('id') id: string,
    @Body() body: { planId: string },
  ) {
    return this.subscriptionService.changePlan(id, body.planId);
  }

  /**
   * Verifica se o usuário logado tem acesso a uma feature específica.
   * Usado pelo app para habilitar/desabilitar botões antes de navegar.
   * Exemplo: GET /mobile/subscription/check-feature?feature=cashback
   */
  @Get('subscription/check-feature')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Verificar acesso a uma feature pelo plano ativo',
    description: 'Retorna { hasAccess: boolean, reason, plan, features }. Use para bloquear funcionalidades no app.',
  })
  async checkFeatureAccess(@Req() req: Request, @Query('feature') feature: string) {
    const userId = (req as any).user?.id;
    return this.subscriptionService.checkFeatureAccess(userId, feature ?? '');
  }
}