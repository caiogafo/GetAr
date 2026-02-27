import { Controller, Get, Post, Delete, Body, Param, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { CardService } from './card.service';
import { Request } from 'express';

@ApiTags('📱 MOBILE - CARTÕES')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('mobile/cards')
export class CardController {
  constructor(private readonly cardService: CardService) {}

  @Get()
  @ApiOperation({ summary: 'Listar cartões salvos do usuário' })
  async findAll(@Req() req: Request) {
    const userId = (req as any).user?.id;
    return this.cardService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Salvar novo cartão' })
  async create(
    @Body() body: { lastFour: string; brand: string; holderName: string; expiryDate: string; token: string },
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    return this.cardService.create(userId, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover cartão salvo' })
  async remove(@Param('id') id: string, @Req() req: Request) {
    const userId = (req as any).user?.id;
    return this.cardService.remove(userId, id);
  }
}
