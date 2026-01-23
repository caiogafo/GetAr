import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const getDashboardData = async (req: Request, res: Response) => {
  try {
    const [totalClients, totalTechs, totalServices] = await Promise.all([
      prisma.client.count(),
      prisma.technician.count(),
      prisma.service.count(),
    ]);

    // Soma o valor de todos os serviços para o card de faturamento
    const aggregate = await prisma.service.aggregate({
      _sum: { value: true }
    });

    res.json({
      totalUsers: totalClients,
      totalProviders: totalTechs,
      totalRequests: totalServices,
      revenue: aggregate._sum.value || 0
    });
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar dados do dashboard" });
  }
};

// Lista clientes com busca opcional (query string ?search=...)
export const getClientsWithSearch = async (req: Request, res: Response) => {
  const { search } = req.query;
  
  try {
    let clients;
    
    if (search) {
      // SQLite não suporta mode: 'insensitive', então buscamos normalmente
      clients = await prisma.client.findMany({
        where: {
          OR: [
            { name: { contains: search as string } },
            { email: { contains: search as string } },
            { document: { contains: search as string } },
            { phone: { contains: search as string } }
          ]
        },
        orderBy: { createdAt: 'desc' }
      });
    } else {
      clients = await prisma.client.findMany({
        orderBy: { createdAt: 'desc' }
      });
    }
    
    res.json(clients);
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar clientes" });
  }
};

// Rota para a tela "Detalhes do Usuário" (Figma)
export const getClientDetails = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        services: {
          include: { technician: true }, // Traz o nome do prestador para a tabela
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!client) return res.status(404).json({ error: "Cliente não encontrado" });
    res.json(client);
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar detalhes" });
  }
};

export const createClient = async (req: Request, res: Response) => {
  const { name, document, phone, email, street, number, district, zipCode, city, state } = req.body;
  try {
    const client = await prisma.client.create({
      data: { name, document, phone, email, street, number, district, zipCode, city, state }
    });
    res.status(201).json(client);
  } catch (error) {
    res.status(400).json({ error: "Erro ao cadastrar cliente. Verifique duplicidade de e-mail/documento." });
  }
};

// Listagem Geral de Técnicos (Tela 3)
export const getAllTechnicians = async (req: Request, res: Response) => {
  try {
    const techs = await prisma.technician.findMany({
      orderBy: { name: 'asc' }
    });
    res.json(techs);
  } catch (error) {
    res.status(500).json({ error: "Erro ao listar técnicos" });
  }
};

// Detalhes do Técnico - removida duplicação, a implementação correta está logo abaixo

export const getFinanceTable = async (req: Request, res: Response) => {
  try {
    const transactions = await prisma.transaction.findMany({
      orderBy: { date: 'desc' }
    });
    
    // Retorna os dados mapeados para as colunas do Figma
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: "Erro ao carregar tabela financeira" });
  }
};

// FAQ: Lista e cria perguntas frequentes
export const getFAQ = async (req: Request, res: Response) => {
  const faqs = await prisma.fAQ.findMany();
  res.json(faqs);
};

export const createFAQ = async (req: Request, res: Response) => {
  const { question, answer } = req.body;
  const newFaq = await prisma.fAQ.create({ data: { question, answer } });
  res.status(201).json(newFaq);
};

// FINANCEIRO: Rota de estorno (botão "..." na tabela)
export const refundTransaction = async (req: Request, res: Response) => {
  const { id } = req.params;
  const updated = await prisma.transaction.update({
    where: { id },
    data: { status: "Estornado", collectedAmount: 0 }
  });
  res.json(updated);
};

// --- GESTÃO DE CLIENTES ---
// PATCH /admin/clients/:id
export const updateClient = async (req: Request, res: Response) => {
  const { id } = req.params;
  const data = req.body;
  try {
    const user = await prisma.user.update({ where: { id }, data });
    return res.json(user);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar cliente." });
  }
};

// DELETE /admin/clients/:id
export const deleteClient = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    await prisma.user.delete({ where: { id } });
    return res.json({ message: "Cliente removido." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao remover cliente." });
  }
};

// --- GESTÃO DE TÉCNICOS ---
// GET /admin/technicians/:id
export const getTechnicianDetails = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const tech = await prisma.user.findUnique({
        where: { id },
        include: { servicesAsTech: true } // Inclui histórico de serviços feitos
    });
    return res.json(tech);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar técnico." });
  }
};

// PATCH /admin/technicians/:id
export const updateTechnician = async (req: Request, res: Response) => {
  const { id } = req.params;
  const data = req.body;
  try {
    const tech = await prisma.user.update({ where: { id }, data });
    return res.json(tech);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar técnico." });
  }
};

// DELETE /admin/technicians/:id
export const deleteTechnician = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    await prisma.user.delete({ where: { id } });
    return res.json({ message: "Técnico removido." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao remover técnico." });
  }
};

// --- GESTÃO DE FAQ ---
export const updateFAQ = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { question, answer } = req.body;
  try {
    const faq = await prisma.fAQ.update({ where: { id }, data: { question, answer } });
    return res.json(faq);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar FAQ." });
  }
};

export const deleteFAQ = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    await prisma.fAQ.delete({ where: { id } });
    return res.json({ message: "FAQ removida." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao remover FAQ." });
  }
};