import { Controller, Post, Body, Get, Param } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - PAGAMENTO')
@Controller('mobile') // As rotas começam com /mobile para manter padrão
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('payments/process')
  @ApiOperation({ summary: 'Processar pagamento (Gera Link MP)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        serviceId: { type: 'string', description: 'Use para pagamento de serviço comum/on demand' },
        pmocId: { type: 'string', description: 'Use para pagamento de PMOC' },
        amount: { type: 'number', example: 350 },
        description: { type: 'string', example: 'Pagamento Get Air' },
        email: { type: 'string', example: 'cliente@email.com' },
        userId: { type: 'string', description: 'Opcional. ID do usuário pagador' },
        appScheme: { type: 'string', example: 'getair://payment', description: 'Opcional. Base do deep link de retorno' },
        backUrls: {
          type: 'object',
          description: 'Opcional. Se enviado, sobrescreve os back_urls do gateway',
          properties: {
            success: { type: 'string', example: 'getair://payment/success?type=pmoc&id=123' },
            failure: { type: 'string', example: 'getair://payment/failure?type=pmoc&id=123' },
            pending: { type: 'string', example: 'getair://payment/pending?type=pmoc&id=123' },
          },
        },
      },
    },
  })
  async processPayment(@Body() body: any) {
    return this.paymentService.processPayment(body);
  }

  @Post('cards')
  @ApiOperation({ summary: 'Salvar novo cartão' })
  async saveCard() {
    return this.paymentService.saveCard();
  }

  @Get('cards/:userId')
  @ApiOperation({ summary: 'Listar cartões do usuário' })
  async getUserCards(@Param('userId') userId: string) {
    return this.paymentService.getUserCards(userId);
  }
}