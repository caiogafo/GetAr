import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class ProfileService {
  constructor(private prisma: PrismaService) {}

  /** Formata um perfil para resposta (photoUrl, profileType, documentFormatted, birthDateFormatted). Opcional: user para incluir email/phone. */
  formatProfile(profile: any, user?: { email?: string; phone?: string }) {
    let photoUrl = null;
    if (profile.photo) {
      photoUrl = profile.photo.startsWith('http')
        ? profile.photo
        : `http://localhost:3000/uploads/${profile.photo}`;
    }
    const doc = (profile.document ?? '').replace(/\D/g, '');
    const documentFormatted =
      doc.length === 11
        ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : doc.length === 14
          ? doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
          : profile.document;
    let birthDateFormatted = profile.birthDate;
    if (birthDateFormatted && /^\d{4}-\d{2}-\d{2}$/.test(birthDateFormatted)) {
      const [y, m, d] = birthDateFormatted.split('-');
      birthDateFormatted = `${d}/${m}/${y.slice(2)}`;
    }
    const profileType =
      profile.cnpj || profile.companyType ? 'Pessoa Juridica' : 'Pessoa Física';
    const base = {
      ...profile,
      photoUrl,
      profileType,
      documentFormatted,
      birthDateFormatted,
    };
    if (user) {
      (base as any).email = user.email;
      (base as any).phone = user.phone;
    }
    return base;
  }

  /** Lista todos os perfis do usuário (para a tela Meus perfis). */
  async listByUserId(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const profiles = await this.prisma.profile.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return profiles.map((p) => this.formatProfile(p, { email: user.email, phone: user.phone }));
  }

  /** Retorna o perfil padrão (ativo) do usuário. */
  async getDefaultByUserId(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;
    const profile = await this.prisma.profile.findFirst({
      where: { userId, isDefault: true },
    });
    if (profile) return this.formatProfile(profile, { email: user.email, phone: user.phone });
    return null;
  }

  /** Retorna um perfil por id (se existir), sem formatar. */
  async getById(profileId: string) {
    return this.prisma.profile.findUnique({
      where: { id: profileId },
    });
  }

  /** Cria um novo perfil (ex.: adicionar perfil TECNICO para quem já é CLIENTE). */
  async create(userId: string, data: any) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const role = (data.role || 'CLIENTE').toUpperCase();
    if (!['CLIENTE', 'TECNICO'].includes(role)) {
      throw new BadRequestException('role deve ser CLIENTE ou TECNICO.');
    }
    const isFirstProfile = (await this.prisma.profile.count({ where: { userId } })) === 0;
    const profile = await this.prisma.profile.create({
      data: {
        userId,
        role,
        isDefault: isFirstProfile,
        name: data.name ?? user.name,
        document: data.document ?? user.document,
        birthDate: data.birthDate ?? null,
        photo: data.photo ?? user.photo ?? null,
        cep: data.cep ?? user.cep,
        address: data.address ?? user.address,
        number: data.number ?? user.number,
        complement: data.complement ?? user.complement ?? null,
        neighborhood: data.neighborhood ?? user.neighborhood,
        city: data.city ?? user.city,
        state: data.state ?? user.state,
        addressNickname: data.addressNickname ?? user.addressNickname ?? null,
        companyName: data.companyName ?? user.companyName ?? null,
        tradingName: data.tradingName ?? user.tradingName ?? null,
        cnpj: data.cnpj ?? user.cnpj ?? null,
        companyType: data.companyType ?? user.companyType ?? null,
        legalRepName: data.legalRepName ?? user.legalRepName ?? null,
        legalRepCpf: data.legalRepCpf ?? user.legalRepCpf ?? null,
        category: data.category ?? user.category ?? null,
        workDescription: data.workDescription ?? user.workDescription ?? null,
      },
    });
    return this.formatProfile(profile);
  }

  /** Define o perfil ativo (isDefault). */
  async setDefault(userId: string, profileId: string) {
    const profile = await this.prisma.profile.findFirst({
      where: { id: profileId, userId },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    await this.prisma.$transaction([
      this.prisma.profile.updateMany({
        where: { userId },
        data: { isDefault: false },
      }),
      this.prisma.profile.update({
        where: { id: profileId },
        data: { isDefault: true },
      }),
    ]);
    return { message: 'Perfil ativado.', profile: this.formatProfile({ ...profile, isDefault: true }) };
  }

  /** Remove um perfil. Não permite remover o último. */
  async remove(userId: string, profileId: string) {
    const profile = await this.prisma.profile.findFirst({
      where: { id: profileId, userId },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    const count = await this.prisma.profile.count({ where: { userId } });
    if (count <= 1) {
      throw new BadRequestException('Não é possível excluir o único perfil.');
    }
    await this.prisma.profile.delete({ where: { id: profileId } });
    if (profile.isDefault) {
      const next = await this.prisma.profile.findFirst({
        where: { userId },
      });
      if (next) {
        await this.prisma.profile.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }
    return { message: 'Perfil excluído.' };
  }

  /** Atualiza um perfil (por profileId). */
  async update(profileId: string, userId: string, data: any, file?: Express.Multer.File) {
    const profile = await this.prisma.profile.findFirst({
      where: { id: profileId, userId },
    });
    if (!profile) throw new NotFoundException('Perfil não encontrado.');
    const dataToUpdate: any = {};
    const allowed = [
      'name', 'document', 'birthDate', 'cep', 'address', 'number',
      'complement', 'neighborhood', 'city', 'state', 'addressNickname',
      'companyName', 'tradingName', 'cnpj', 'companyType', 'legalRepName', 'legalRepCpf',
      'category', 'workDescription',
    ];
    allowed.forEach((k) => {
      if (data[k] !== undefined) dataToUpdate[k] = data[k];
    });
    if (file) {
      dataToUpdate.photo = (file as any).location || file.filename;
    }
    const updated = await this.prisma.profile.update({
      where: { id: profileId },
      data: dataToUpdate,
    });
    return { message: 'Perfil atualizado!', profile: this.formatProfile(updated) };
  }
}
