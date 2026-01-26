import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Passo 1: Criar solicitação (Dados Básicos)
export const createPmocInitial = async (req: Request, res: Response) => {
  const { 
    userId, cnpj, companyName, cep, address, number, 
    neighborhood, city, state, contractDuration, maintenanceType 
  } = req.body;

  try {
    const pmoc = await prisma.pmocRequest.create({
      data: {
        userId,
        cnpj,
        companyName,
        cep,
        address,
        number,
        neighborhood,
        city,
        state,
        contractDuration,
        maintenanceType,
        status: "Rascunho" // Começa como Rascunho até por as fotos
      }
    });

    return res.status(201).json({ message: "Dados iniciais salvos", pmocId: pmoc.id });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao iniciar PMOC." });
  }
};

// 2. Passo 2: Finalizar solicitação (Upload de Fotos e Observações)
export const finishPmocRequest = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { observations } = req.body;
  const files = req.files as Express.Multer.File[]; // Array de fotos

  try {
    // AJUSTE S3: Mapeia as fotos corretamente
    if (files && files.length > 0) {
      await prisma.pmocRequestPhoto.createMany({
        data: files.map((file: any) => ({
          url: file.location || file.filename, // Pega URL da Amazon ou Nome do Arquivo Local
          pmocRequestId: id
        }))
      });
    }

    const pmoc = await prisma.pmocRequest.update({
      where: { id },
      data: {
        observations,
        status: "Pendente" // Agora vai para o Mural de Técnicos
      },
      include: { photos: true }
    });

    return res.json({ message: "Solicitação PMOC enviada!", pmoc });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao finalizar PMOC." });
  }
};

// 3. Mural: Listar PMOCs disponíveis para Técnicos
export const getAvailablePmocs = async (req: Request, res: Response) => {
  try {
    const pmocs = await prisma.pmocRequest.findMany({
      where: { status: "Pendente" },
      include: { photos: true, user: { select: { name: true } } }
    });
    return res.json(pmocs);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar oportunidades." });
  }
};

// 4. Técnico faz uma Proposta
export const makePmocOffer = async (req: Request, res: Response) => {
  const { pmocId, technicianId, price, description } = req.body;

  try {
    const offer = await prisma.pmocOffer.create({
      data: {
        pmocRequestId: pmocId,
        technicianId,
        price: parseFloat(price),
        description,
        status: "Pendente"
      }
    });
    return res.status(201).json({ message: "Proposta enviada!", offer });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao enviar proposta." });
  }
};

// 5. Cliente vê as Propostas recebidas
export const getPmocOffers = async (req: Request, res: Response) => {
  const { id } = req.params; // ID do PMOC
  try {
    const offers = await prisma.pmocOffer.findMany({
      where: { pmocRequestId: id },
      include: { technician: { select: { name: true, photo: true, stars: true } } }
    });
    return res.json(offers);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar propostas." });
  }
};

// 6. Cliente Aceita Proposta
export const acceptPmocOffer = async (req: Request, res: Response) => {
  const { offerId } = req.params;

  try {
    const selectedOffer = await prisma.pmocOffer.findUnique({ where: { id: offerId } });
    if (!selectedOffer) return res.status(404).json({ error: "Oferta não encontrada." });

    // Atualiza o PMOC com o técnico vencedor
    await prisma.pmocRequest.update({
      where: { id: selectedOffer.pmocRequestId },
      data: {
        technicianId: selectedOffer.technicianId,
        status: "Aguardando Assinatura" // Próximo passo: Assinar contrato
      }
    });

    // Rejeita as outras
    await prisma.pmocOffer.updateMany({
      where: { pmocRequestId: selectedOffer.pmocRequestId, NOT: { id: offerId } },
      data: { status: "Rejeitado" }
    });

    await prisma.pmocOffer.update({
      where: { id: offerId },
      data: { status: "Aceito" }
    });

    return res.json({ message: "Proposta aceita! Aguardando assinatura." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao aceitar proposta." });
  }
};

// 7. Assinatura Digital do Contrato
export const signPmocContract = async (req: Request, res: Response) => {
  const { id } = req.params;
  const file = req.file; // Imagem da assinatura

  if (!file) return res.status(400).json({ error: "Nenhuma assinatura enviada." });

  try {
    const pmoc = await prisma.pmocRequest.update({
      where: { id },
      data: {
        // AJUSTE S3: Salva URL ou Nome
        clientSignature: (file as any).location || file.filename, 
        signedAt: new Date(),
        status: "Ativo" // Contrato valendo!
      }
    });
    return res.json({ message: "Contrato assinado e ativo!", pmoc });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao salvar assinatura." });
  }
};