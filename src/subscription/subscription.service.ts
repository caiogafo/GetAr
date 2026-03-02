import { Injectable, NotFoundException, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class SubscriptionService {
  constructor(private prisma: PrismaService) {}

  // Função auxiliar para calcular endDate baseado no período (assumindo mensal por padrão)
  private calculateEndDate(startDate: Date, billingCycle: string = 'MONTHLY'): Date {
    const endDate = new Date(startDate);
    if (billingCycle === 'YEARLY') {
      endDate.setFullYear(endDate.getFullYear() + 1);
    } else {
      // MONTHLY por padrão
      endDate.setMonth(endDate.getMonth() + 1);
    }
    return endDate;
  }

  // 1. Listar Planos
  async getPlans(role?: string) {
    try {
      const where: any = { active: true };
      
      // Se passar role, adiciona ao filtro
      if (role) {
        where.role = role;
      }

      const plans = await this.prisma.plan.findMany({ 
        where,
        orderBy: { price: 'asc' }, // Ordena por preço crescente
      });

      return plans;
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar planos.');
    }
  }

  // 2. Assinar Plano
  async subscribe(data: any) {
    const { userId, planId, autoRenew = true } = data;

    try {
      // Verifica se o plano existe
      const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
      if (!plan) throw new NotFoundException('Plano não encontrado.');

      const startDate = new Date();
      const endDate = this.calculateEndDate(startDate);

      // Cria ou Atualiza a assinatura (Upsert)
      const sub = await this.prisma.userSubscription.upsert({
        where: { userId },
        update: {
          planId,
          status: 'Ativo',
          startDate,
          endDate,
          autoRenew: autoRenew ?? true,
        },
        create: {
          userId,
          planId,
          status: 'Ativo',
          startDate,
          endDate,
          autoRenew: autoRenew ?? true,
        },
      });

      // Gera histórico
      await this.prisma.subscriptionHistory.create({
        data: {
          subscriptionId: sub.id,
          amount: plan.price,
          status: 'Pago',
        },
      });

      return { 
        message: `Assinatura do ${plan.name} realizada com sucesso!`,
        subscription: {
          id: sub.id,
          planId: sub.planId,
          status: sub.status,
          startDate: sub.startDate,
          endDate: sub.endDate,
          autoRenew: sub.autoRenew,
        },
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Erro ao processar assinatura.');
    }
  }

  // 3. Ver Minha Assinatura (com validação automática de expiração)
  async getMySubscription(userId: string) {
    try {
      const sub = await this.prisma.userSubscription.findUnique({
        where: { userId },
        include: {
          plan: true,
          history: {
            orderBy: { paymentDate: 'desc' }, // Mais recente primeiro
          },
        },
      });

      // Se não tiver assinatura, retorna objeto padrão
      if (!sub) {
        return { status: 'Sem Assinatura', plan: null, history: [] };
      }

      // Validação automática de expiração
      let finalStatus = sub.status;
      const now = new Date();
      
      if (sub.endDate && sub.endDate < now && sub.status === 'Ativo') {
        finalStatus = 'Expirado';
        // Atualiza status no banco se expirado
        await this.prisma.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'Expirado' },
        });
      }

      return {
        ...sub,
        status: finalStatus,
      };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar dados da assinatura.');
    }
  }

  // 4. Atualizar Assinatura (autoRenew, status, etc.)
  async updateSubscription(subscriptionId: string, data: { autoRenew?: boolean; status?: string }) {
    try {
      const sub = await this.prisma.userSubscription.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) throw new NotFoundException('Assinatura não encontrada.');

      const updateData: any = {};
      if (data.autoRenew !== undefined) updateData.autoRenew = data.autoRenew;
      if (data.status !== undefined) updateData.status = data.status;

      const updated = await this.prisma.userSubscription.update({
        where: { id: subscriptionId },
        data: updateData,
        include: { plan: true },
      });

      return {
        message: 'Assinatura atualizada com sucesso!',
        subscription: updated,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Erro ao atualizar assinatura.');
    }
  }

  // 5. Cancelar Assinatura
  async cancelSubscription(subscriptionId: string) {
    try {
      const sub = await this.prisma.userSubscription.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) throw new NotFoundException('Assinatura não encontrada.');

      if (sub.status === 'Cancelado') {
        throw new BadRequestException('Assinatura já está cancelada.');
      }

      const updated = await this.prisma.userSubscription.update({
        where: { id: subscriptionId },
        data: {
          status: 'Cancelado',
          autoRenew: false, // Desativa renovação automática ao cancelar
        },
        include: { plan: true },
      });

      return {
        message: 'Assinatura cancelada com sucesso!',
        subscription: updated,
      };
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException('Erro ao cancelar assinatura.');
    }
  }

  // 6. Verificar acesso a uma feature pelo plano ativo
  async checkFeatureAccess(userId: string, feature: string) {
    const sub = await this.prisma.userSubscription.findUnique({
      where: { userId },
      include: { plan: true },
    });

    if (!sub || sub.status !== 'Ativo') {
      return {
        hasAccess: false,
        reason: 'Sem assinatura ativa.',
        plan: null,
      };
    }

    const now = new Date();
    if (sub.endDate && sub.endDate < now) {
      return {
        hasAccess: false,
        reason: 'Assinatura expirada.',
        plan: sub.plan?.name ?? null,
      };
    }

    const features = (sub.plan?.features ?? '').split(',').map((f) => f.trim().toLowerCase());
    const hasFeature = features.some((f) => f.includes(feature.toLowerCase()));

    return {
      hasAccess: hasFeature,
      reason: hasFeature ? null : `Sua assinatura "${sub.plan?.name}" não inclui esta funcionalidade.`,
      plan: sub.plan?.name ?? null,
      features: sub.plan?.features ?? '',
    };
  }

  // 7. Alterar Plano
  async changePlan(subscriptionId: string, newPlanId: string) {
    try {
      const sub = await this.prisma.userSubscription.findUnique({
        where: { id: subscriptionId },
        include: { plan: true },
      });

      if (!sub) throw new NotFoundException('Assinatura não encontrada.');

      const newPlan = await this.prisma.plan.findUnique({ where: { id: newPlanId } });
      if (!newPlan) throw new NotFoundException('Novo plano não encontrado.');

      if (sub.planId === newPlanId) {
        throw new BadRequestException('Você já está neste plano.');
      }

      // Calcula novo endDate baseado na data atual
      const startDate = new Date();
      const endDate = this.calculateEndDate(startDate);

      const updated = await this.prisma.userSubscription.update({
        where: { id: subscriptionId },
        data: {
          planId: newPlanId,
          startDate,
          endDate,
          status: 'Ativo', // Ativa se estava cancelado/expirado
        },
        include: { plan: true },
      });

      // Gera histórico da mudança de plano
      await this.prisma.subscriptionHistory.create({
        data: {
          subscriptionId: sub.id,
          amount: newPlan.price,
          status: 'Pago',
        },
      });

      return {
        message: `Plano alterado para ${newPlan.name} com sucesso!`,
        subscription: updated,
      };
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException('Erro ao alterar plano.');
    }
  }
}