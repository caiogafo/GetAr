import {
  Injectable,
  InternalServerErrorException,
  NotImplementedException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MercadoPagoConfig, Preference } from 'mercadopago';

const PLATFORM_FEE_PERCENT = Number(process.env.PLATFORM_FEE_PERCENT) || 15;

@Injectable()
export class PaymentService {
  private client: MercadoPagoConfig;

  constructor(private prisma: PrismaService) {
    this.client = new MercadoPagoConfig({
      accessToken: process.env.MP_ACCESS_TOKEN || '',
    });
  }

  /**
   * Processa pagamento com split (plataforma + técnico).
   * O backend calcula o split a partir do serviceId (serviço já deve ter técnico aceito).
   * App não precisa enviar technicianId nem outros campos de split.
   */
  async processPayment(data: any) {
    const { serviceId, amount, description, email, userId } = data;
    const amountNum = Number(amount);
    if (!serviceId || amountNum <= 0) {
      throw new BadRequestException('serviceId e amount são obrigatórios e amount deve ser maior que zero.');
    }

    try {
      const service = await this.prisma.serviceRequest.findUnique({
        where: { id: serviceId },
        include: {
          technician: { select: { id: true, name: true } },
        },
      });
      if (!service) throw new BadRequestException('Serviço não encontrado.');
      if (!service.technicianId || !service.technician) {
        throw new BadRequestException(
          'Este serviço ainda não possui técnico definido. Aceite um orçamento antes de pagar.',
        );
      }

      const platformShare = Math.round((amountNum * PLATFORM_FEE_PERCENT) / 100 * 100) / 100;
      const technicianShare = Math.round((amountNum - platformShare) * 100) / 100;

      const preference = new Preference(this.client);
      const result = await preference.create({
        body: {
          items: [
            {
              id: serviceId,
              title: description || 'Serviço Get Air',
              quantity: 1,
              unit_price: amountNum,
            },
          ],
          payer: {
            email: email || 'email@cliente.com',
          },
          back_urls: {
            success: 'https://seusite.com/success',
            failure: 'https://seusite.com/failure',
            pending: 'https://seusite.com/pending',
          },
          notification_url: 'https://api.getair.com.br/webhooks/payment',
        },
      });

      await this.prisma.transaction.create({
        data: {
          userId: userId ?? undefined,
          amount: amountNum,
          totalAmount: amountNum,
          type: 'credit',
          status: 'pending',
          description: `Pagamento MP: ${result.id}`,
        },
      });

      await this.prisma.payment.upsert({
        where: { serviceId },
        create: {
          serviceId,
          amount: amountNum,
          status: 'Pendente',
          platformShare,
          technicianShare,
        },
        update: {
          amount: amountNum,
          platformShare,
          technicianShare,
        },
      });

      return {
        transactionId: result.id,
        paymentUrl: result.init_point,
        sandboxUrl: result.sandbox_init_point,
        splitBreakdown: {
          total: amountNum,
          platformShare,
          technicianShare,
          platformFeePercent: PLATFORM_FEE_PERCENT,
          technicianId: service.technician.id,
          technicianName: service.technician.name,
        },
      };
    } catch (error: any) {
      if (error?.status === 400 || error instanceof BadRequestException) throw error;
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