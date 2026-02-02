import { Controller, Post, Body, Get, Param } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - PAGAMENTO')
@Controller('mobile') // As rotas começam com /mobile para manter padrão
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('payments/process')
  @ApiOperation({ summary: 'Processar pagamento (Gera Link MP)' })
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