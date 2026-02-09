import { Injectable, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import * as nodemailer from 'nodemailer';

const MESSAGE_MAX_LENGTH = 2000;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** E-mail que recebe as mensagens do Fale Conosco (temporariamente ou fixo). */
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || process.env.EMAIL_USER || 'caiogafo@gmail.com';

@Injectable()
export class SupportService {
  private transporter: nodemailer.Transporter | null = null;

  constructor(private prisma: PrismaService) {
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASS;
    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
        tls: { rejectUnauthorized: false },
      });
    }
  }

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

  // 2. Enviar Mensagem de Contato (Fale Conosco)
  async createSupportTicket(data: any) {
    const name = typeof data?.name === 'string' ? data.name.trim() : '';
    const email = typeof data?.email === 'string' ? data.email.trim() : '';
    const message = typeof data?.message === 'string' ? data.message.trim() : '';

    if (!name) throw new BadRequestException('Nome é obrigatório.');
    if (!email) throw new BadRequestException('E-mail é obrigatório.');
    if (!message) throw new BadRequestException('Mensagem é obrigatória.');
    if (message.length > MESSAGE_MAX_LENGTH) {
      throw new BadRequestException(`Mensagem deve ter no máximo ${MESSAGE_MAX_LENGTH} caracteres.`);
    }

    try {
      const ticket = await this.prisma.supportTicket.create({
        data: { name, email, message },
      });

      if (this.transporter) {
        try {
          await this.transporter.sendMail({
            from: process.env.EMAIL_USER || 'Get Air <noreply@getair.com>',
            to: SUPPORT_EMAIL,
            subject: `[Fale Conosco] ${name} - ${email}`,
            text: message,
            html: `<p><strong>De:</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p><p><strong>Mensagem:</strong></p><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`,
          });
        } catch (mailErr) {
          console.error('Erro ao enviar e-mail do Fale Conosco:', mailErr);
          // Não falha o request; o ticket já foi salvo
        }
      }

      return { message: 'Mensagem enviada com sucesso!', ticket };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao enviar mensagem.');
    }
  }

  // 2.1 Informações de contato (WhatsApp, e-mail) – tela Fale Conosco
  async getContactInfo() {
    try {
      const settings = await this.prisma.settings.findFirst();
      if (!settings) return { email: null, telefone: null, whatsappUrl: null };

      const email = settings.email ?? null;
      const telefone = settings.telefone ?? null;
      const digits = telefone ? telefone.replace(/\D/g, '') : '';
      const whatsappUrl =
        digits.length >= 10
          ? `https://wa.me/55${digits}`
          : null;

      return { email, telefone, whatsappUrl };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar informações de contato.');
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