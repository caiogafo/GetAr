import { Controller, Get, Param } from '@nestjs/common';
import { CashService } from './cash.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - CARTEIRA (GET.CASH)')
@Controller('mobile/cash')
export class CashController {
  constructor(private readonly cashService: CashService) {}

  @Get('balance/:userId')
  @ApiOperation({ summary: 'Consultar saldo e últimas movimentações' })
  async getBalance(@Param('userId') userId: string) {
    return this.cashService.getBalance(userId);
  }

  @Get('statement/:userId')
  @ApiOperation({ summary: 'Extrato completo de transações' })
  async getWalletStatement(@Param('userId') userId: string) {
    return this.cashService.getWalletStatement(userId);
  }
}