import { Controller, Get, Patch, Param, Body, Query, HttpException, HttpStatus, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NotificationService } from './notification.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { Request } from 'express';

@ApiTags('📱 MOBILE - NOTIFICAÇÕES')
@Controller('mobile/notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @ApiOperation({ summary: 'Listar notificações do usuário (Home técnico/cliente)' })
  async list(
    @Query('userId') userId: string,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('limit') limit?: string,
  ) {
    if (!userId) throw new HttpException('userId é obrigatório.', HttpStatus.BAD_REQUEST);
    const unreadOnlyBool = unreadOnly === 'true';
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.notificationService.findAllByUser(userId, {
      unreadOnly: unreadOnlyBool,
      limit: limitNum,
    });
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar notificação como lida' })
  async markAsRead(@Param('id') id: string, @Body() body: { userId: string }) {
    if (!body.userId) throw new HttpException('userId é obrigatório.', HttpStatus.BAD_REQUEST);
    return this.notificationService.markAsRead(id, body.userId);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Marcar todas as notificações do usuário como lidas' })
  async markAllAsRead(@Body() body: { userId: string }) {
    if (!body.userId) throw new HttpException('userId é obrigatório.', HttpStatus.BAD_REQUEST);
    return this.notificationService.markAllAsRead(body.userId);
  }

  @Patch('device-token')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registrar/atualizar device token FCM para push notifications' })
  async updateDeviceToken(
    @Body() body: { deviceToken: string },
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    if (!body.deviceToken) throw new HttpException('deviceToken é obrigatório.', HttpStatus.BAD_REQUEST);
    return this.notificationService.updateDeviceToken(userId, body.deviceToken);
  }
}
