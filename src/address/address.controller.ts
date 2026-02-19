import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { AddressService } from './address.service';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - ENDEREÇO')
@Controller('mobile/address') // As rotas serão /mobile/address/...
export class AddressController {
  constructor(private readonly addressService: AddressService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Listar endereços do usuário' })
  async findAll(@Param('userId') userId: string) {
    return this.addressService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Adicionar novo endereço' })
  async create(@Body() body: any) {
    return this.addressService.create(body);
  }

  @Patch('set-default')
  @ApiOperation({ summary: 'Definir endereço como padrão' })
  async setDefault(@Body() body: { userId: string; addressId: string }) {
    return this.addressService.setAsDefault(body.userId, body.addressId);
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
  @ApiOperation({ summary: 'Deletar endereço' })
  async remove(@Param('id') id: string) {
    return this.addressService.remove(id);
  }
}