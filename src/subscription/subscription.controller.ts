import { Controller, Get, Post, Body, Param, Query, Patch } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - PLANOS')
@Controller('mobile') // Prefixo geral
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get('plans')
  @ApiOperation({ summary: 'Listar planos disponíveis (Básico, Business)' })
  async getPlans(@Query('role') role?: string) {
    return this.subscriptionService.getPlans(role);
  }

  @Post('subscribe')
  @ApiOperation({ summary: 'Assinar um plano' })
  async subscribe(@Body() body: { userId: string; planId: string; autoRenew?: boolean }) {
    return this.subscriptionService.subscribe(body);
  }

  @Get('subscription/:userId')
  @ApiOperation({ summary: 'Ver meu plano e histórico de assinaturas (com validação automática de expiração)' })
  async getMySubscription(@Param('userId') userId: string) {
    return this.subscriptionService.getMySubscription(userId);
  }

  @Patch('subscription/:id')
  @ApiOperation({ summary: 'Atualizar assinatura (autoRenew, status)' })
  async updateSubscription(
    @Param('id') id: string,
    @Body() body: { autoRenew?: boolean; status?: string },
  ) {
    return this.subscriptionService.updateSubscription(id, body);
  }

  @Patch('subscription/:id/cancel')
  @ApiOperation({ summary: 'Cancelar assinatura' })
  async cancelSubscription(@Param('id') id: string) {
    return this.subscriptionService.cancelSubscription(id);
  }

  @Patch('subscription/:id/change-plan')
  @ApiOperation({ summary: 'Alterar plano da assinatura' })
  async changePlan(
    @Param('id') id: string,
    @Body() body: { planId: string },
  ) {
    return this.subscriptionService.changePlan(id, body.planId);
  }
}