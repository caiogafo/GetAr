import { Injectable, InternalServerErrorException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AddressService {
  constructor(private prisma: PrismaService) {}

  /** Valida latitude (-90 a 90) e longitude (-180 a 180). */
  private validateCoords(lat: number, lng: number): void {
    if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
      throw new BadRequestException('latitude e longitude devem ser números.');
    }
    if (lat < -90 || lat > 90) throw new BadRequestException('latitude deve estar entre -90 e 90.');
    if (lng < -180 || lng > 180) throw new BadRequestException('longitude deve estar entre -180 e 180.');
  }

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

  // 4. Atualizar apenas latitude e longitude do endereço (para On Demand)
  async updateLocation(
    id: string,
    data: { latitude: number; longitude: number },
    userId?: string,
  ) {
    this.validateCoords(data.latitude, data.longitude);

    const address = await this.prisma.address.findUnique({ where: { id } });
    if (!address) throw new NotFoundException('Endereço não encontrado.');

    if (userId != null && address.userId !== userId) {
      throw new BadRequestException('Este endereço não pertence ao usuário.');
    }

    const updated = await this.prisma.address.update({
      where: { id },
      data: { latitude: data.latitude, longitude: data.longitude },
    });

    // Sincroniza com User para o fluxo On Demand (create usa User.latitude/longitude)
    await this.prisma.user.update({
      where: { id: address.userId },
      data: { latitude: data.latitude, longitude: data.longitude },
    });

    return { message: 'Endereço atualizado.', address: updated };
  }

  // 5. Definir como Principal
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