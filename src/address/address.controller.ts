import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Req } from '@nestjs/common';
import { AddressService } from './address.service';
import { ApiTags, ApiOperation, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { Request } from 'express';

@ApiTags('📱 MOBILE - ENDEREÇO')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('mobile/address')
export class AddressController {
  constructor(private readonly addressService: AddressService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar endereços do usuário',
    description: 'Todos os endereços do usuário do JWT (cliente), incluindo flags de padrão.',
  })
  async findAll(@Req() req: Request) {
    const userId = (req as any).user?.id;
    return this.addressService.findAll(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Adicionar novo endereço',
    description: 'Cria endereço vinculado ao usuário; campos típicos: rua, número, cidade, CEP, lat/lng.',
  })
  async create(@Body() body: any, @Req() req: Request) {
    const userId = (req as any).user?.id;
    return this.addressService.create({ ...body, userId });
  }

  @Patch('set-default')
  @ApiOperation({
    summary: 'Definir endereço como padrão',
    description: 'Body: `userId` e `addressId`. O JWT tem prioridade sobre `userId` quando presente.',
  })
  async setDefault(@Body() body: { userId: string; addressId: string }, @Req() req: Request) {
    const tokenUserId = (req as any).user?.id;
    return this.addressService.setAsDefault(tokenUserId || body.userId, body.addressId);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Atualizar localização do endereço (lat/lng)',
    description: 'Usado no fluxo On Demand: "Usar minha localização agora". Atualiza apenas latitude e longitude. Opcional: ?userId= para validar pertencimento.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['latitude', 'longitude'],
      properties: {
        latitude: { type: 'number', example: -23.5505 },
        longitude: { type: 'number', example: -46.6333 },
      },
    },
  })
  async updateLocation(
    @Param('id') id: string,
    @Body() body: { latitude: number; longitude: number },
    @Query('userId') userId?: string,
  ) {
    return this.addressService.updateLocation(id, body, userId);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Deletar endereço',
    description: 'Remove o endereço pelo ID. Validar regras se for o único ou padrão.',
  })
  async remove(@Param('id') id: string) {
    return this.addressService.remove(id);
  }
}