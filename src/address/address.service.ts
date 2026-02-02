import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AddressService {
  constructor(private prisma: PrismaService) {}

  // 1. Listar endereços do usuário
  async findAll(userId: string) {
    try {
      return await this.prisma.address.findMany({
        where: { userId },
        orderBy: { isDefault: 'desc' }, // Principal aparece primeiro
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar endereços.');
    }
  }

  // 2. Adicionar novo endereço
  async create(data: any) {
    const { userId, title, cep, street, number, complement, neighborhood, city, state, isDefault } = data;

    try {
      // Se marcou como principal, desmarca os outros antes
      if (isDefault) {
        await this.prisma.address.updateMany({
          where: { userId },
          data: { isDefault: false },
        });
      }

      const address = await this.prisma.address.create({
        data: {
          userId,
          title: title || 'Meu Endereço',
          cep,
          street,
          number,
          complement,
          neighborhood,
          city,
          state,
          isDefault: isDefault || false,
        },
      });

      return { message: 'Endereço salvo!', address };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao salvar endereço.');
    }
  }

  // 3. Deletar endereço
  async remove(id: string) {
    try {
      await this.prisma.address.delete({ where: { id } });
      return { message: 'Endereço removido.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao deletar endereço.');
    }
  }

  // 4. Definir como Principal
  async setAsDefault(userId: string, addressId: string) {
    try {
      await this.prisma.$transaction([
        // Tira o status de principal de todos desse usuário
        this.prisma.address.updateMany({
          where: { userId },
          data: { isDefault: false },
        }),
        // Define o novo principal
        this.prisma.address.update({
          where: { id: addressId },
          data: { isDefault: true },
        }),
      ]);

      return { message: 'Endereço principal atualizado.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao atualizar endereço principal.');
    }
  }
}