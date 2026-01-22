import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Processa o pagamento do serviço (Tela 7 Pagamento)
export const processPayment = async (req: Request, res: Response) => {
  const { serviceId, amount, cardToken, installments, cpf } = req.body;

  try {
    // Simulação de integração com Gateway (Stripe/Iugu)
    const payment = await prisma.payment.create({
      data: {
        serviceId,
        amount: parseFloat(amount),
        installments: parseInt(installments),
        status: "Pago"
      }
    });

    // Atualiza o serviço para o próximo status do fluxo
    await prisma.service.update({
      where: { id: serviceId },
      data: { status: "Aguardando Técnico" } 
    });

    return res.status(201).json({ message: "Pagamento processado com sucesso!", payment });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao processar pagamento." });
  }
};

// 2. Salva um novo cartão na carteira do usuário
export const saveCard = async (req: Request, res: Response) => {
  const { userId, lastFour, brand, holderName, expiryDate, token } = req.body;

  try {
    const newCard = await prisma.card.create({
      data: {
        userId,
        lastFour, // Os 4 dígitos que aparecem no dropdown
        brand,    // Ex: "Visa" ou "Mastercard"
        holderName,
        expiryDate,
        token     // Token seguro para transações futuras
      }
    });
    return res.status(201).json(newCard);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao salvar cartão na carteira." });
  }
};

// 3. Lista os cartões salvos para o Dropdown (Tela 7 Pagamento)
export const getUserCards = async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const cards = await prisma.card.findMany({
      where: { userId },
      select: {
        id: true,
        lastFour: true,
        brand: true,
        holderName: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });
    return res.json(cards);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar cartões salvos." });
  }
};