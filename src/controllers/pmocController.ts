import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Cria a solicitação inicial (Dados da Empresa) - Step 1
export const createPmocInitial = async (req: Request, res: Response) => {
  const { userId, cnpj, companyName, cep, address, number, complement, neighborhood, city, state } = req.body;

  try {
    const newPmoc = await prisma.pmocRequest.create({
      data: {
        userId,
        cnpj,
        companyName,
        cep,
        address,
        number,
        complement,
        neighborhood,
        city,
        state,
        contractDuration: "", // Fica vazio até a próxima tela
        maintenanceType: ""   // Fica vazio até a próxima tela
      }
    });

    return res.status(201).json(newPmoc);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao iniciar solicitação de PMOC." });
  }
};

// 2. Finaliza a solicitação (Equipamentos e Fotos) - Step 2
export const finishPmocRequest = async (req: Request, res: Response) => {
  const { id } = req.params; // ID do PmocRequest criado no Passo 1
  const { contractDuration, maintenanceType, observations, equipments } = req.body;
  const files = req.files as Express.Multer.File[];

  try {
    // Atualiza os dados técnicos
    const updatedPmoc = await prisma.pmocRequest.update({
      where: { id },
      data: {
        contractDuration,
        maintenanceType,
        observations,
        status: "Pendente" // Agora fica visível para os técnicos
      },
    });

    // Salva os equipamentos
    const equipmentList = typeof equipments === 'string' ? JSON.parse(equipments) : equipments;
    
    if (equipmentList && equipmentList.length > 0) {
      await prisma.pmocRequestEquipment.createMany({
        data: equipmentList.map((item: any) => ({
          type: item.type,
          quantity: parseInt(item.quantity),
          pmocRequestId: id
        }))
      });
    }

    // Salva as fotos
    if (files && files.length > 0) {
      await prisma.pmocRequestPhoto.createMany({
        data: files.map(file => ({
          url: file.filename,
          pmocRequestId: id
        }))
      });
    }

    return res.json({ message: "Solicitação de PMOC finalizada com sucesso!", updatedPmoc });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao finalizar a solicitação." });
  }
};

// 3. Mural: Lista solicitações de PMOC disponíveis para os técnicos verem
export const getAvailablePmocs = async (req: Request, res: Response) => {
  try {
    const pmocs = await prisma.pmocRequest.findMany({
      where: { 
        status: "Pendente" // Só mostra o que ainda não foi fechado
      },
      include: {
        equipments: true, // Mostra quais máquinas são
        photos: true,      // Mostra as fotos para ele avaliar
        user: {            // Traz bairro/cidade
            select: {
                neighborhood: true,
                city: true,
                state: true
            }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    return res.json(pmocs);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar oportunidades de PMOC." });
  }
};

// 4. Técnico envia uma proposta de valor (R$) para um contrato
export const makePmocOffer = async (req: Request, res: Response) => {
  const { pmocId, technicianId, monthlyValue, comment } = req.body;

  try {
    const pmoc = await prisma.pmocRequest.findUnique({ where: { id: pmocId } });
    
    if (!pmoc) {
      return res.status(404).json({ error: "Pedido de PMOC não encontrado." });
    }

    const offer = await prisma.pmocOffer.create({
      data: {
        pmocRequestId: pmocId,
        technicianId,
        monthlyValue: parseFloat(monthlyValue),
        comment,
        status: "Pendente"
      }
    });

    return res.status(201).json({ message: "Proposta enviada com sucesso!", offer });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao enviar proposta de PMOC." });
  }
};

// 5. Cliente vê as propostas que recebeu
export const getPmocOffers = async (req: Request, res: Response) => {
  const { id } = req.params; // ID do PMOC

  try {
    const offers = await prisma.pmocOffer.findMany({
      where: { 
        pmocRequestId: id 
      },
      include: {
        technician: { // Traz os dados do técnico para mostrar no card
          select: {
            id: true,
            name: true,
            photo: true,
            // Se tiver avaliação, poderia trazer aqui também
          }
        }
      },
      orderBy: {
        monthlyValue: 'asc' // Mostra do mais barato para o mais caro
      }
    });

    return res.json(offers);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar ofertas do PMOC." });
  }
};

// 6. Cliente aceita uma proposta (Fecha o contrato e rejeita as outras)
export const acceptPmocOffer = async (req: Request, res: Response) => {
  const { offerId } = req.params;

  try {
    // 1. Busca a oferta para saber de qual PMOC estamos falando
    const selectedOffer = await prisma.pmocOffer.findUnique({
      where: { id: offerId }
    });

    if (!selectedOffer) {
      return res.status(404).json({ error: "Proposta não encontrada." });
    }

    const pmocId = selectedOffer.pmocRequestId;

    // 2. Executa a mágica: Transação atômica (tudo ou nada)
    await prisma.$transaction([
      // PASSO A: Rejeita TODAS as ofertas deste PMOC primeiro
      prisma.pmocOffer.updateMany({
        where: { pmocRequestId: pmocId },
        data: { status: "Rejeitado" }
      }),

      // PASSO B: Agora marca SÓ a escolhida como "Aceito" (sobrescrevendo o rejeitado acima)
      prisma.pmocOffer.update({
        where: { id: offerId },
        data: { status: "Aceito" }
      }),

      // PASSO C: Muda o status do contrato principal para "Ativo"
      prisma.pmocRequest.update({
        where: { id: pmocId },
        data: { status: "Ativo" }
      })
    ]);

    return res.json({ message: "Contrato fechado! As outras propostas foram dispensadas automaticamente." });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao aceitar proposta." });
  }
};