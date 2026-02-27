import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class CardService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: string) {
    return this.prisma.card.findMany({
      where: { userId },
      select: { id: true, lastFour: true, brand: true, holderName: true, expiryDate: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, data: { lastFour: string; brand: string; holderName: string; expiryDate: string; token: string }) {
    if (!data.lastFour || !data.brand || !data.holderName || !data.expiryDate || !data.token) {
      throw new BadRequestException('lastFour, brand, holderName, expiryDate e token são obrigatórios.');
    }
    const card = await this.prisma.card.create({
      data: { userId, ...data },
      select: { id: true, lastFour: true, brand: true, holderName: true, expiryDate: true, createdAt: true },
    });
    return { message: 'Cartão salvo com sucesso!', card };
  }

  async remove(userId: string, cardId: string) {
    const card = await this.prisma.card.findUnique({ where: { id: cardId } });
    if (!card) throw new NotFoundException('Cartão não encontrado.');
    if (card.userId !== userId) throw new BadRequestException('Este cartão não pertence ao usuário.');
    await this.prisma.card.delete({ where: { id: cardId } });
    return { message: 'Cartão removido.' };
  }
}
