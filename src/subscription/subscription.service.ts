import { Injectable, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class SubscriptionService {
  constructor(private prisma: PrismaService) {}

  // 1. Listar Planos
  async getPlans(role?: string) {
    try {
      const where: any = { active: true };
      
      // Se passar role, adiciona ao filtro
      if (role) {
        where.role = role;
      }

      return await this.prisma.plan.findMany({ where });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar planos.');
    }
  }

  // 2. Assinar Plano
  async subscribe(data: any) {
    const { userId, planId } = data; // cardId seria usado no gateway

    try {
      // Verifica se o plano existe
      const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
      if (!plan) throw new NotFoundException('Plano não encontrado.');

      // Cria ou Atualiza a assinatura (Upsert)
      const sub = await this.prisma.userSubscription.upsert({
        where: { userId },
        update: {
          planId,
          status: 'Ativo',
          startDate: new Date(),
        },
        create: {
          userId,
          planId,
          status: 'Ativo',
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

      return { message: `Assinatura do ${plan.name} realizada com sucesso!` };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Erro ao processar assinatura.');
    }
  }

  // 3. Ver Minha Assinatura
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

      // Se não tiver assinatura, retorna objeto padrão (para o front não quebrar)
      if (!sub) {
        return { status: 'Sem Assinatura', plan: null, history: [] };
      }

      return sub;
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar dados da assinatura.');
    }
  }
}