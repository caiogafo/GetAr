import { Injectable, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class CashService {
  constructor(private prisma: PrismaService) {}

  // 1. Extrato Completo
  async getWalletStatement(userId: string) {
    try {
      const wallet = await this.prisma.wallet.findUnique({
        where: { userId },
        include: {
          transactions: {
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!wallet) {
        throw new NotFoundException('Carteira não encontrada para este usuário.');
      }

      return {
        balance: wallet.balance,
        transactions: wallet.transactions,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Erro ao buscar extrato da Get.Cash.');
    }
  }

  // 2. Saldo e Últimas Movimentações (Resumo)
  async getBalance(userId: string) {
    try {
      const wallet = await this.prisma.wallet.findUnique({
        where: { userId },
        include: {
          transactions: {
            orderBy: { createdAt: 'desc' },
            take: 10, // Pega as últimas 10 movimentações
          },
        },
      });

      if (!wallet) {
        throw new NotFoundException('Carteira não encontrada.');
      }

      return wallet;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Erro ao buscar saldo.');
    }
  }
}