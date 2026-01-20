import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const getDashboardData = async (req: Request, res: Response) => {
  try {
    const [totalClients, totalTechs, totalServices] = await Promise.all([
      prisma.client.count(),
      prisma.technician.count(),
      prisma.service.count(),
    ]);

    res.json({
      totalUsers: totalClients,
      totalProviders: totalTechs,
      totalRequests: totalServices,
      revenue: "00,00" // Faturamento inicial conforme o Figma
    });
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar dados do dashboard" });
  }
};

export const createClient = async (req: Request, res: Response) => {
  const { name, document, phone, email, status } = req.body;
  try {
    const client = await prisma.client.create({
      data: { name, document, phone, email, status: status || "Ativo" }
    });
    res.status(201).json(client);
  } catch (error) {
    res.status(400).json({ error: "Erro ao cadastrar cliente." });
  }
};