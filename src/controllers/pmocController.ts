import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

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

export const finishPmocRequest = async (req: Request, res: Response) => {
  const { id } = req.params; // ID do PmocRequest criado no Passo 1
  const { contractDuration, maintenanceType, observations, equipments } = req.body;
  const files = req.files as Express.Multer.File[];

  try {
    const updatedPmoc = await prisma.pmocRequest.update({
      where: { id },
      data: {
        contractDuration,
        maintenanceType,
        observations,
      },
    });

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
    return res.status(500).json({ error: "Erro ao finalizar a solicitação." });
  }
};

// Lista solicitações de PMOC disponíveis para os técnicos verem
export const getAvailablePmocs = async (req: Request, res: Response) => {
  try {
    const pmocs = await prisma.pmocRequest.findMany({
      where: { 
        status: "Pendente" // Só mostra o que ainda não foi fechado
      },
      include: {
        equipments: true, // Mostra quais máquinas são
        photos: true      // Mostra as fotos para ele avaliar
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