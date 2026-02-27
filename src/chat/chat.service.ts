import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  // 1. Criar ou recuperar sala de chat (idempotente por referenceId + clientId + technicianId)
  async getOrCreateRoom(data: {
    referenceId: string;
    referenceType: string;
    clientId: string;
    technicianId: string;
  }) {
    const { referenceId, referenceType, clientId, technicianId } = data;

    if (!referenceId || !referenceType || !clientId || !technicianId) {
      throw new BadRequestException('referenceId, referenceType, clientId e technicianId são obrigatórios.');
    }

    const existing = await this.prisma.chatRoom.findUnique({
      where: { referenceId_clientId_technicianId: { referenceId, clientId, technicianId } },
    });

    if (existing) {
      return { room: existing };
    }

    const room = await this.prisma.chatRoom.create({
      data: { referenceId, referenceType, clientId, technicianId },
    });

    return { room };
  }

  // 2. Listar mensagens de uma sala (paginado)
  async getMessages(roomId: string, page = 1, limit = 50) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Sala de chat não encontrada.');

    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      this.prisma.chatMessage.findMany({
        where: { roomId },
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit,
        include: {
          sender: { select: { id: true, name: true, photo: true } },
        },
      }),
      this.prisma.chatMessage.count({ where: { roomId } }),
    ]);

    return {
      messages: messages.map((m) => ({
        id: m.id,
        roomId: m.roomId,
        senderId: m.senderId,
        senderName: m.sender.name,
        content: m.content,
        createdAt: m.createdAt,
      })),
      total,
      page,
    };
  }

  // 3. Enviar mensagem
  async sendMessage(roomId: string, senderId: string, content: string) {
    if (!content?.trim()) throw new BadRequestException('content não pode ser vazio.');

    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Sala de chat não encontrada.');

    if (room.clientId !== senderId && room.technicianId !== senderId) {
      throw new BadRequestException('Você não é participante desta sala.');
    }

    const msg = await this.prisma.chatMessage.create({
      data: { roomId, senderId, content: content.trim() },
    });

    return {
      message: {
        id: msg.id,
        roomId: msg.roomId,
        senderId: msg.senderId,
        content: msg.content,
        createdAt: msg.createdAt,
      },
    };
  }

  // 4. Listar salas do usuário logado
  async getRooms(userId: string) {
    const rooms = await this.prisma.chatRoom.findMany({
      where: {
        OR: [{ clientId: userId }, { technicianId: userId }],
      },
      include: {
        client: { select: { id: true, name: true, photo: true } },
        technician: { select: { id: true, name: true, photo: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const result = await Promise.all(
      rooms.map(async (room) => {
        const lastMsg = room.messages[0] ?? null;
        const unreadCount = await this.prisma.chatMessage.count({
          where: { roomId: room.id, readAt: null, NOT: { senderId: userId } },
        });

        const otherParticipant = room.clientId === userId ? room.technician : room.client;

        return {
          id: room.id,
          referenceId: room.referenceId,
          referenceType: room.referenceType,
          lastMessage: lastMsg?.content ?? null,
          lastMessageAt: lastMsg?.createdAt ?? null,
          unreadCount,
          otherParticipant: {
            id: otherParticipant.id,
            name: otherParticipant.name,
            photoUrl: otherParticipant.photo,
          },
        };
      }),
    );

    return { rooms: result };
  }
}
