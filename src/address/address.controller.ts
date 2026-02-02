import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { AddressService } from './address.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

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

  @Delete(':id')
  @ApiOperation({ summary: 'Deletar endereço' })
  async remove(@Param('id') id: string) {
    return this.addressService.remove(id);
  }
}