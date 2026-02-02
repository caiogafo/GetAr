import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class SupportService {
  constructor(private prisma: PrismaService) {}

  // 1. Listar FAQs
  async getMobileFAQs() {
    try {
      return await this.prisma.fAQ.findMany({
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar FAQs.');
    }
  }

  // 2. Enviar Mensagem de Contato
  async createSupportTicket(data: any) {
    const { name, email, message } = data;

    try {
      const ticket = await this.prisma.supportTicket.create({
        data: { name, email, message },
      });
      return { message: 'Mensagem enviada com sucesso!', ticket };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao enviar mensagem.');
    }
  }

  // 3. Buscar Termos e Privacidade
  async getLegalText(type?: string) {
    try {
      const settings = await this.prisma.settings.findFirst();

      if (!settings) {
        return { content: 'Texto não configurado.' };
      }

      if (type === 'privacy') {
        return { content: settings.privacyPolicy || 'Política de privacidade não definida.' };
      } else {
        // Padrão retorna Termos de Uso
        return { content: settings.termsOfUse || 'Termos de uso não definidos.' };
      }
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar textos legais.');
    }
  }
}