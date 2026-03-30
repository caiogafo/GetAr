import { Controller, Get, Post, Body, Param, Query, Request, UseGuards } from '@nestjs/common';
import { ChatService } from './chat.service';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';

@ApiTags('📱 MOBILE - CHAT')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('mobile/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('rooms')
  @ApiOperation({
    summary: 'Criar ou recuperar sala de chat (idempotente)',
    description:
      'Envie participantes e contexto (ex.: serviceId ou pmocId). Se já existir sala para o mesmo contexto, retorna a existente.',
  })
  async getOrCreateRoom(@Body() body: any) {
    return this.chatService.getOrCreateRoom(body);
  }

  @Get('rooms')
  @ApiOperation({
    summary: 'Listar salas do usuário logado',
    description: 'Inbox de conversas do usuário autenticado (cliente ou técnico).',
  })
  async getRooms(@Request() req: any) {
    return this.chatService.getRooms(req.user.id);
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({
    summary: 'Listar mensagens de uma sala (paginado)',
    description: 'Query `page` e `limit` (padrões no handler). Ordem cronológica conforme serviço.',
  })
  async getMessages(
    @Param('roomId') roomId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatService.getMessages(roomId, page ? parseInt(page) : 1, limit ? parseInt(limit) : 50);
  }

  @Post('rooms/:roomId/messages')
  @ApiOperation({
    summary: 'Enviar mensagem em uma sala',
    description: 'Body `{ "content": "texto" }`. Autor = usuário do JWT.',
  })
  async sendMessage(
    @Param('roomId') roomId: string,
    @Body() body: { content: string },
    @Request() req: any,
  ) {
    return this.chatService.sendMessage(roomId, req.user.id, body.content);
  }
}
