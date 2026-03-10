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

  private buildBackUrls(data: any, referenceType: 'service' | 'pmoc', referenceId: string) {
    const custom = data?.backUrls;
    if (custom?.success && custom?.failure && custom?.pending) {
      return custom;
    }

    const baseScheme = (data?.appScheme || 'getair://payment').replace(/\/$/, '');
    return {
      success: `${baseScheme}/success?type=${referenceType}&id=${referenceId}`,
      failure: `${baseScheme}/failure?type=${referenceType}&id=${referenceId}`,
      pending: `${baseScheme}/pending?type=${referenceType}&id=${referenceId}`,
    };
  }

  /**
   * Processa pagamento com split (plataforma + técnico).
   * O backend calcula o split a partir do serviceId ou pmocId.
   * App não precisa enviar technicianId nem outros campos de split.
   */
  async processPayment(data: any) {
    const { serviceId, pmocId, amount, description, email, userId } = data;
    const amountNum = Number(amount);
    if ((!serviceId && !pmocId) || amountNum <= 0) {
      throw new BadRequestException('serviceId ou pmocId são obrigatórios e amount deve ser maior que zero.');
    }
    if (serviceId && pmocId) {
      throw new BadRequestException('Envie apenas um identificador por pagamento: serviceId ou pmocId.');
    }

    try {
      const isPmoc = !!pmocId;
      const referenceId = pmocId || serviceId;

      let technician: { id: string; name: string } | null = null;
      let title = description || (isPmoc ? 'Contrato PMOC Get Air' : 'Serviço Get Air');

      if (isPmoc) {
        const pmoc = await this.prisma.pmocRequest.findUnique({
          where: { id: pmocId },
          include: {
            technician: { select: { id: true, name: true } },
          },
        });
        if (!pmoc) throw new BadRequestException('PMOC não encontrado.');
        if (!pmoc.technicianId || !pmoc.technician) {
          throw new BadRequestException(
            'Este PMOC ainda não possui técnico definido. Aceite uma proposta antes de pagar.',
          );
        }
        technician = pmoc.technician;
        title = description || `PMOC - ${pmoc.companyName || 'Get Air'}`;
      } else {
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
        technician = service.technician;
      }

      const platformShare = Math.round((amountNum * PLATFORM_FEE_PERCENT) / 100 * 100) / 100;
      const technicianShare = Math.round((amountNum - platformShare) * 100) / 100;
      const backUrls = this.buildBackUrls(data, isPmoc ? 'pmoc' : 'service', referenceId);

      const preference = new Preference(this.client);
      const result = await preference.create({
        body: {
          items: [
            {
              id: referenceId,
              title,
              quantity: 1,
              unit_price: amountNum,
            },
          ],
          payer: {
            email: email || 'email@cliente.com',
          },
          back_urls: backUrls,
          auto_return: 'approved',
          external_reference: `${isPmoc ? 'PMOC' : 'SERVICE'}:${referenceId}`,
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
          description: `Pagamento MP ${isPmoc ? 'PMOC' : 'SERVICE'}: ${result.id}`,
        },
      });

      if (!isPmoc && serviceId) {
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
      }

      return {
        transactionId: result.id,
        paymentUrl: result.init_point,
        sandboxUrl: result.sandbox_init_point,
        referenceType: isPmoc ? 'PMOC' : 'SERVICE',
        referenceId,
        backUrls,
        splitBreakdown: {
          total: amountNum,
          platformShare,
          technicianShare,
          platformFeePercent: PLATFORM_FEE_PERCENT,
          technicianId: technician!.id,
          technicianName: technician!.name,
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