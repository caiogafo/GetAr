import { Injectable, InternalServerErrorException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { presignIfS3Url } from '../config/s3-presign';

@Injectable()
export class PmocService {
  constructor(private prisma: PrismaService) {}

  private async mapPhotoUrl(url: string, baseUrl?: string): Promise<string> {
    if (!url) return url;

    // URL já absoluta (ex.: S3). Se for privada, tenta pré-assinar.
    if (/^https?:\/\//i.test(url)) {
      return presignIfS3Url(url);
    }

    const safeBase = (baseUrl || '').replace(/\/+$/, '');
    if (url.startsWith('/uploads/')) return `${safeBase}${url}`;
    if (url.startsWith('uploads/')) return `${safeBase}/${url}`;
    return `${safeBase}/uploads/${url}`;
  }

  private async mapPmocPhotos<T extends { photos?: Array<{ url: string }> }>(
    pmoc: T,
    baseUrl?: string,
  ): Promise<T> {
    if (!Array.isArray(pmoc?.photos) || pmoc.photos.length === 0) return pmoc;

    const photos = await Promise.all(
      pmoc.photos.map(async (p) => ({
        ...p,
        url: await this.mapPhotoUrl(p.url, baseUrl),
      })),
    );
    return { ...pmoc, photos };
  }

  // 1. Passo 1: Criar solicitação (Rascunho)
  async createInitial(data: any) {
    try {
      const pmoc = await this.prisma.pmocRequest.create({
        data: {
          userId: data.userId,
          cnpj: data.cnpj,
          companyName: data.companyName,
          cep: data.cep,
          address: data.address,
          number: data.number,
          neighborhood: data.neighborhood,
          city: data.city,
          state: data.state,
          contractDuration: data.contractDuration,
          maintenanceType: data.maintenanceType,
          status: 'Rascunho',
        },
      });
      return { message: 'Dados iniciais salvos', pmocId: pmoc.id };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao iniciar PMOC.');
    }
  }

  // 2. Passo 2: Finalizar (Uploads)
  async finishRequest(
    id: string,
    observations: string,
    files: Array<Express.Multer.File>,
    baseUrl?: string,
  ) {
    try {
      // Salva as fotos, se houver
      if (files && files.length > 0) {
        await this.prisma.pmocRequestPhoto.createMany({
          data: files.map((file: any) => ({
            url: file.location || file.filename,
            pmocRequestId: id,
          })),
        });
      }

      const pmoc = await this.prisma.pmocRequest.update({
        where: { id },
        data: {
          observations,
          status: 'Pendente', // Vai para o mural
        },
        include: { photos: true },
      });

      const mappedPmoc = await this.mapPmocPhotos(pmoc, baseUrl);
      return { message: 'Solicitação PMOC enviada!', pmoc: mappedPmoc };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao finalizar PMOC.');
    }
  }

  // 3. Mural de PMOCs
  async getAvailable(baseUrl?: string) {
    try {
      const pmocs = await this.prisma.pmocRequest.findMany({
        where: { status: 'Pendente' },
        include: {
          photos: true,
          user: { select: { name: true } },
        },
      });
      return Promise.all(pmocs.map((p) => this.mapPmocPhotos(p, baseUrl)));
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar oportunidades.');
    }
  }

  // 4. Técnico envia Proposta (legado — pmocId no body)
  async makeOffer(data: any) {
    try {
      const offer = await this.prisma.pmocOffer.create({
        data: {
          pmocRequestId: data.pmocId,
          technicianId: data.technicianId,
          price: parseFloat(data.price),
          description: data.description,
          status: 'Pendente',
        },
      });
      return { message: 'Proposta enviada!', offer };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao enviar proposta.');
    }
  }

  // 4b. Técnico envia Proposta (pmocId via path param)
  async makeOfferById(pmocId: string, data: any) {
    if (!data.technicianId) throw new BadRequestException('technicianId é obrigatório.');
    if (!data.price) throw new BadRequestException('price é obrigatório.');

    const pmoc = await this.prisma.pmocRequest.findUnique({ where: { id: pmocId } });
    if (!pmoc) throw new NotFoundException('Solicitação PMOC não encontrada.');

    try {
      const offer = await this.prisma.pmocOffer.create({
        data: {
          pmocRequestId: pmocId,
          technicianId: data.technicianId,
          price: parseFloat(data.price),
          description: data.description ?? null,
          status: 'PENDING',
        },
      });
      return {
        message: 'Proposta enviada com sucesso',
        offer: {
          id: offer.id,
          pmocId: offer.pmocRequestId,
          technicianId: offer.technicianId,
          price: offer.price,
          description: offer.description,
          status: offer.status,
          createdAt: offer.createdAt,
        },
      };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao enviar proposta.');
    }
  }

  // 5. Ver Propostas (Cliente)
  async getOffers(pmocId: string) {
    try {
      return await this.prisma.pmocOffer.findMany({
        where: { pmocRequestId: pmocId },
        include: {
          technician: { select: { name: true, photo: true, stars: true } },
        },
      });
    } catch (error) {
      throw new InternalServerErrorException('Erro ao buscar propostas.');
    }
  }

  // 6. Aceitar Proposta
  async acceptOffer(offerId: string) {
    try {
      const selectedOffer = await this.prisma.pmocOffer.findUnique({ where: { id: offerId } });
      if (!selectedOffer) throw new NotFoundException('Oferta não encontrada.');

      // Atualiza o PMOC
      await this.prisma.pmocRequest.update({
        where: { id: selectedOffer.pmocRequestId },
        data: {
          technicianId: selectedOffer.technicianId,
          status: 'Aguardando Assinatura',
        },
      });

      // Rejeita as outras
      await this.prisma.pmocOffer.updateMany({
        where: { pmocRequestId: selectedOffer.pmocRequestId, NOT: { id: offerId } },
        data: { status: 'Rejeitado' },
      });

      // Aceita a escolhida
      await this.prisma.pmocOffer.update({
        where: { id: offerId },
        data: { status: 'Aceito' },
      });

      return { message: 'Proposta aceita! Aguardando assinatura.' };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao aceitar proposta.');
    }
  }

  // 7. Assinar Contrato
  async signContract(id: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Nenhuma assinatura enviada.');

    try {
      const signatureUrl = (file as any).location || file.filename;

      const pmoc = await this.prisma.pmocRequest.update({
        where: { id },
        data: {
          clientSignature: signatureUrl,
          signedAt: new Date(),
          status: 'Ativo',
        },
      });
      return { message: 'Contrato assinado e ativo!', pmoc };
    } catch (error) {
      throw new InternalServerErrorException('Erro ao salvar assinatura.');
    }
  }

  // 8. Cancelar PMOC
  async cancelPmoc(id: string, userId: string) {
    if (!userId) throw new BadRequestException('Usuário autenticado é obrigatório.');

    const pmoc = await this.prisma.pmocRequest.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        technicianId: true,
        status: true,
      },
    });

    if (!pmoc) throw new NotFoundException('PMOC não encontrado.');
    if (pmoc.status === 'Cancelado') {
      return { message: 'PMOC já estava cancelado.' };
    }

    const canCancel = pmoc.userId === userId || pmoc.technicianId === userId;
    if (!canCancel) {
      throw new BadRequestException('Você não tem permissão para cancelar este PMOC.');
    }

    const updated = await this.prisma.pmocRequest.update({
      where: { id },
      data: { status: 'Cancelado' },
    });

    return {
      message: 'PMOC cancelado com sucesso.',
      pmoc: updated,
    };
  }
}