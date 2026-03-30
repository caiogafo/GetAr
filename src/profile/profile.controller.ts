import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';
import { ProfileService } from './profile.service';

@ApiTags('📱 MOBILE - PERFIS')
@Controller('mobile/profiles')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get(':userId')
  @ApiOperation({
    summary: 'Listar perfis do usuário (Meus perfis)',
    description: 'Um usuário pode ter perfil Cliente e Técnico; lista todos os vínculos.',
  })
  async list(@Param('userId') userId: string) {
    return this.profileService.listByUserId(userId);
  }

  @Post()
  @ApiOperation({
    summary: 'Criar novo perfil (ex.: adicionar perfil Técnico)',
    description: 'Body com `userId` e `role` (ex.: CLIENTE | TECNICO) mais campos extras do perfil.',
  })
  @ApiBody({ description: 'userId, role (CLIENTE | TECNICO) e dados do perfil' })
  async create(@Body() body: { userId: string; role?: string; [k: string]: any }) {
    const { userId, ...data } = body;
    if (!userId) throw new Error('userId é obrigatório.');
    return this.profileService.create(userId, data);
  }

  @Patch(':id/activate')
  @ApiOperation({
    summary: 'Ativar perfil (definir como perfil em uso)',
    description: 'Query obrigatória `userId`. Define qual perfil está ativo na sessão do app.',
  })
  async activate(@Param('id') profileId: string, @Query('userId') userId: string) {
    if (!userId) throw new Error('userId é obrigatório (query: ?userId=...).');
    return this.profileService.setDefault(userId, profileId);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Excluir perfil',
    description: 'Query `userId` obrigatória. Remove perfil secundário se permitido pela regra de negócio.',
  })
  async remove(@Param('id') profileId: string, @Query('userId') userId: string) {
    if (!userId) throw new Error('userId é obrigatório (query: ?userId=...).');
    return this.profileService.remove(userId, profileId);
  }
}
