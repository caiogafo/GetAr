import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Lista os Planos Disponíveis (Tela "Planos")
export const getPlans = async (req: Request, res: Response) => {
  const { role } = req.query; // Filtra planos por "CLIENTE" ou "TECNICO"

  try {
    const plans = await prisma.plan.findMany({
      where: { 
        active: true,
        // Se passar role, filtra. Se não, traz tudo.
        ...(role ? { role: String(role) } : {})
      }
    });
    return res.json(plans);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar planos." });
  }
};

// 2. Assinar um Plano (Botão "Assinar agora")
export const subscribeToPlan = async (req: Request, res: Response) => {
  const { userId, planId, cardId } = req.body; // cardId seria usado no gateway de pagto

  try {
    // Verifica se o plano existe
    const plan = await prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) return res.status(404).json({ error: "Plano não encontrado." });

    // Lógica simplificada: Cria ou Atualiza a assinatura
    // Na vida real, aqui chamaria o Stripe/Iugu para criar a recorrência
    
    const sub = await prisma.userSubscription.upsert({
      where: { userId },
      update: { 
        planId, 
        status: 'Ativo',
        startDate: new Date()
      },
      create: {
        userId,
        planId,
        status: 'Ativo'
      }
    });

    // Gera o registro no histórico (para a tela Histórico)
    await prisma.subscriptionHistory.create({
      data: {
        subscriptionId: sub.id,
        amount: plan.price,
        status: "Pago"
      }
    });

    return res.json({ message: `Assinatura do ${plan.name} realizada com sucesso!` });

  } catch (error) {
    return res.status(500).json({ error: "Erro ao processar assinatura." });
  }
};

// 3. Tela "Meu Plano" e "Histórico"
export const getMySubscription = async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const sub = await prisma.userSubscription.findUnique({
      where: { userId },
      include: {
        plan: true,
        history: {
          orderBy: { paymentDate: 'desc' } // O mais recente primeiro
        }
      }
    });

    if (!sub) {
      return res.json({ status: "Sem Assinatura", plan: null, history: [] });
    }

    return res.json(sub);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar dados da assinatura." });
  }
};