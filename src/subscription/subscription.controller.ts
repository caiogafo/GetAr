import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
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
  async subscribe(@Body() body: any) {
    return this.subscriptionService.subscribe(body);
  }

  @Get('subscription/:userId')
  @ApiOperation({ summary: 'Ver meu plano e histórico de assinaturas' })
  async getMySubscription(@Param('userId') userId: string) {
    return this.subscriptionService.getMySubscription(userId);
  }
}