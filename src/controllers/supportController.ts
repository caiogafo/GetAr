import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Tela 15.3 - Listar FAQs
export const getMobileFAQs = async (req: Request, res: Response) => {
  try {
    const faqs = await prisma.fAQ.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return res.json(faqs);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar FAQs." });
  }
};

// 2. Tela 15.4 - Enviar mensagem de Contato
export const createSupportTicket = async (req: Request, res: Response) => {
  const { name, email, message } = req.body;

  try {
    const ticket = await prisma.supportTicket.create({
      data: { name, email, message }
    });
    return res.status(201).json({ message: "Mensagem enviada com sucesso!", ticket });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao enviar mensagem." });
  }
};

// 3. Telas 15.1 e 15.2 - Buscar Termos e Privacidade
export const getLegalText = async (req: Request, res: Response) => {
  const { type } = req.query; // ?type=terms ou ?type=privacy

  try {
    const settings = await prisma.settings.findFirst();
    
    if (!settings) return res.json({ content: "Texto não configurado." });

    if (type === 'privacy') {
      return res.json({ content: settings.privacyPolicy || "Política de privacidade não definida." });
    } else {
      return res.json({ content: settings.termsOfUse || "Termos de uso não definidos." });
    }
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar textos legais." });
  }
};