import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const getWalletStatement = async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    // Busca a carteira e as transações ordenadas pela mais recente
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      include: {
        transactions: {
          orderBy: {
            createdAt: 'desc'
          }
        }
      }
    });

    if (!wallet) {
      return res.status(404).json({ error: "Carteira não encontrada para este usuário." });
    }

    return res.json({
      balance: wallet.balance,
      transactions: wallet.transactions
    });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar extrato da Get.Cash." });
  }
};

// Consulta o saldo atual da Get.Cash do usuário
export const getBalance = async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 10 // Pega as últimas 10 movimentações
        }
      }
    });

    if (!wallet) return res.status(404).json({ error: "Carteira não encontrada." });

    return res.json(wallet);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar saldo." });
  }
};