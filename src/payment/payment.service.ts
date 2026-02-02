import { Injectable, InternalServerErrorException, NotImplementedException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MercadoPagoConfig, Preference } from 'mercadopago';

@Injectable()
export class PaymentService {
  private client: MercadoPagoConfig;

  constructor(private prisma: PrismaService) {
    // Inicializa o Mercado Pago com o Token do .env
    this.client = new MercadoPagoConfig({
      accessToken: process.env.MP_ACCESS_TOKEN || '',
    });
  }

  // 1. Processar Pagamento
  async processPayment(data: any) {
    const { serviceId, amount, description, email, userId } = data;

    try {
      // A. Cria a preferência no Mercado Pago
      const preference = new Preference(this.client);

      const result = await preference.create({
        body: {
          items: [
            {
              id: serviceId,
              title: description || 'Serviço Get Air',
              quantity: 1,
              unit_price: Number(amount),
            },
          ],
          payer: {
            email: email || 'email@cliente.com',
          },
          back_urls: {
            success: 'https://seusite.com/success', // Substitua pelas suas URLs reais
            failure: 'https://seusite.com/failure',
            pending: 'https://seusite.com/pending',
          },
          notification_url: 'https://api.getair.com.br/webhooks/payment',
        },
      });

      // B. Salva a transação no banco
      const transaction = await this.prisma.transaction.create({
        data: {
          userId: userId,
          amount: parseFloat(amount),
          totalAmount: parseFloat(amount), // <--- ADICIONEI ESTA LINHA (CORREÇÃO)
          type: 'credit',
          status: 'pending',
          description: `Pagamento MP: ${result.id}`,
        },
      });

      // C. Retorna os links
      return {
        transactionId: transaction.id,
        paymentUrl: result.init_point,         // Link Produção
        sandboxUrl: result.sandbox_init_point, // Link Testes
      };

    } catch (error) {
      console.error('Erro MP:', error);
      throw new InternalServerErrorException('Erro ao processar pagamento no Mercado Pago.');
    }
  }

  // 2. Salvar Cartão (Stub)
  async saveCard() {
    // Retorna 501 Not Implemented, igual ao seu código original
    throw new NotImplementedException('Funcionalidade gerenciada pelo Mercado Pago.');
  }

  // 3. Listar Cartões (Stub)
  async getUserCards(userId: string) {
    return [];
  }
}