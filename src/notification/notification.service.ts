import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

  async sendPush(deviceToken: string, title: string, body: string) {
    // Aqui viria a integração com Firebase (FCM) ou OneSignal
    console.log(`🔔 [PUSH ENVIADO] Para: ${deviceToken} | Título: ${title} | Msg: ${body}`);
    return true;
  }

  /** Cria notificação no banco (ex: "Serviço disponível a 5km", "Orçamento vence em 10min"). */
  async create(data: {
    userId: string;
    title: string;
    body: string;
    type?: string;
    relatedId?: string;
  }) {
    return this.prisma.notification.create({
      data: {
        userId: data.userId,
        title: data.title,
        body: data.body,
        type: data.type ?? null,
        relatedId: data.relatedId ?? null,
      },
    });
  }

  /** Lista notificações do usuário (para a seção Notificações na Home). */
  async findAllByUser(userId: string, options?: { unreadOnly?: boolean; limit?: number }) {
    const where: { userId: string; readAt?: null } = { userId };
    if (options?.unreadOnly) where.readAt = null;
    const take = options?.limit ?? 50;
    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  /** Marca notificação como lida. */
  async markAsRead(notificationId: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { readAt: new Date() },
    });
  }

  /** Marca todas as notificações do usuário como lidas. */
  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { message: 'Todas as notificações foram marcadas como lidas.' };
  }

  /** Salva/atualiza o device token FCM do usuário para push notifications. */
  async updateDeviceToken(userId: string, deviceToken: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { deviceToken },
    });
    return { message: 'Device token atualizado.' };
  }
}