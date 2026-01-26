import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { MercadoPagoConfig, Preference } from 'mercadopago';

// Configuração inicial do Mercado Pago
const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN || '' });

// 1. Processa Pagamento (Gera o Link de Checkout do Mercado Pago)
export const processPayment = async (req: Request, res: Response) => {
  const { serviceId, amount, description, email, userId } = req.body; 

  try {
    // A. Cria a preferência no Mercado Pago
    const preference = new Preference(client);
    
    const result = await preference.create({
      body: {
        items: [
          {
            id: serviceId,
            title: description || 'Serviço Get Air',
            quantity: 1,
            unit_price: Number(amount),
          },
        ],
        payer: {
          email: email || 'email@cliente.com', // O MP exige um email válido
        },
        back_urls: {
          success: "https://seusite.com/success", // DeepLink do App (configurar depois)
          failure: "https://seusite.com/failure",
          pending: "https://seusite.com/pending",
        },
        notification_url: "https://api.getair.com.br/webhooks/payment", // Sua URL de Webhook
      },
    });

    // B. Salva a transação no banco com status 'Pendente'
    const transaction = await prisma.transaction.create({
      data: {
        userId: userId, 
        amount: parseFloat(amount),
        type: 'credit', 
        status: 'pending',
        description: `Pagamento MP: ${result.id}`
      }
    });

    // C. Retorna o Link de Pagamento para o App abrir
    return res.json({ 
      transactionId: transaction.id,
      paymentUrl: result.init_point,        // Link oficial (Produção)
      sandboxUrl: result.sandbox_init_point // Link de testes
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao processar pagamento no Mercado Pago." });
  }
};

// 2. Salvar Cartão
// OBS: Como estamos usando o Checkout Transparente/Link do MP agora, 
// não salvamos o cartão direto no banco por enquanto para evitar problemas de segurança (PCI).
export const saveCard = async (req: Request, res: Response) => {
    return res.status(501).json({ message: "Funcionalidade gerenciada pelo Mercado Pago." });
};

// 3. Listar Cartões
export const getUserCards = async (req: Request, res: Response) => {
    // Retorna vazio pois o gerenciamento agora é no link do MP
    return res.json([]);
};