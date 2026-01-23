import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Listar endereços do usuário (Tela 11.2)
export const getUserAddresses = async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const addresses = await prisma.address.findMany({
      where: { userId },
      orderBy: { isDefault: 'desc' } // Mostra o Principal primeiro
    });
    return res.json(addresses);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar endereços." });
  }
};

// 2. Adicionar novo endereço (Tela 11.3)
export const addAddress = async (req: Request, res: Response) => {
  const { userId, title, cep, street, number, complement, neighborhood, city, state, isDefault } = req.body;

  try {
    // Se o usuário marcou este como principal, desmarca os outros primeiro
    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId },
        data: { isDefault: false }
      });
    }

    const address = await prisma.address.create({
      data: {
        userId,
        title: title || "Meu Endereço",
        cep,
        street,
        number,
        complement,
        neighborhood,
        city,
        state,
        isDefault: isDefault || false
      }
    });

    return res.status(201).json({ message: "Endereço salvo!", address });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao salvar endereço." });
  }
};

// 3. Deletar endereço (Botão de lixeira na Tela 11.2)
export const deleteAddress = async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    await prisma.address.delete({ where: { id } });
    return res.json({ message: "Endereço removido." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao deletar endereço." });
  }
};

// 4. Definir como Principal (Botão "Definir como principal" no card)
export const setAsDefault = async (req: Request, res: Response) => {
  const { userId, addressId } = req.body;

  try {
    // Transaction para garantir integridade
    await prisma.$transaction([
      // Tira o status de principal de todos
      prisma.address.updateMany({
        where: { userId },
        data: { isDefault: false }
      }),
      // Define o novo principal
      prisma.address.update({
        where: { id: addressId },
        data: { isDefault: true }
      })
    ]);

    return res.json({ message: "Endereço principal atualizado." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar endereço principal." });
  }
};