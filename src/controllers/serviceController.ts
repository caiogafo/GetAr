import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';

// 1. Cria a solicitação inicial (Tela 6.2 - Detalhes do agendamento)
export const createServiceRequest = async (req: Request, res: Response) => {
  const { 
    clientId, 
    type, 
    description, 
    scheduledDate, 
    period, 
    startTime 
  } = req.body;
  
  const files = req.files as Express.Multer.File[];

  try {
    const newService = await prisma.service.create({
      data: {
        clientId,
        type, 
        description,
        scheduledDate,
        period,
        startTime,
        status: "Aguardando Orçamentos" // Status inicial da tela de espera
      }
    });

    if (files && files.length > 0) {
      await prisma.servicePhoto.createMany({
        data: files.map(file => ({
          url: file.filename,
          serviceId: newService.id
        }))
      });
    }

    return res.status(201).json({ 
      message: "Solicitação enviada com sucesso!", 
      serviceId: newService.id 
    });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao criar solicitação de serviço." });
  }
};

// 2. Técnico envia uma proposta (Valor e Nome dinâmicos)
export const sendServiceOffer = async (req: Request, res: Response) => {
  const { serviceId, technicianId, value, comment } = req.body;

  try {
    const offer = await prisma.serviceOffer.create({
      data: {
        serviceId,
        technicianId,
        value: parseFloat(value), // Valor cobrado pelo técnico
        comment, // Comentário personalizado
        status: "Pendente"
      }
    });

    return res.status(201).json(offer);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao enviar orçamento." });
  }
};

// 3. Lista os orçamentos recebidos para o cliente escolher (Tela 6.2 Orçamentos)
export const getServiceOffers = async (req: Request, res: Response) => {
  const { serviceId } = req.params;

  try {
    const offers = await prisma.serviceOffer.findMany({
      where: { serviceId },
      include: {
        technician: { // Traz os dados do técnico (Nome, Foto, Avaliação)
          select: {
            name: true,
            photo: true,
            // Aqui poderíamos incluir a média de Ratings futuramente
          }
        }
      }
    });

    return res.json(offers);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar orçamentos." });
  }
};

// 4. Cliente aceita o orçamento escolhido
export const acceptOffer = async (req: Request, res: Response) => {
  const { offerId } = req.params;

  try {
    const offer = await prisma.serviceOffer.findUnique({
      where: { id: offerId }
    });

    if (!offer) return res.status(404).json({ error: "Oferta não encontrada." });

    // Atualiza o serviço com o técnico e valor final
    await prisma.service.update({
      where: { id: offer.serviceId },
      data: {
        technicianId: offer.technicianId,
        value: offer.value, // Valor do orçamento aceito
        status: "Agendado" // Muda o status para a tela de acompanhamento
      }
    });

    // Marca a proposta como aceita
    await prisma.serviceOffer.update({
      where: { id: offerId },
      data: { status: "Aceito" }
    });

    return res.json({ message: "Orçamento aceito com sucesso!" });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao aceitar orçamento." });
  }
};

// 5. Técnico confirma chegada COM BIOMETRIA (Check-in)
export const confirmArrival = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { biometricValidated } = req.body; // O App envia true se o FaceID/Digital passou

  if (!biometricValidated) {
    return res.status(403).json({ error: "Validação biométrica obrigatória para iniciar o serviço." });
  }

  try {
    await prisma.service.update({
      where: { id },
      data: { 
        status: "Em andamento",
        checkInAt: new Date(), // Registra o horário real do check-in
        biometricCheckIn: true 
      }
    });
    return res.json({ message: "Check-in biométrico realizado com sucesso!" });
  } catch (error) {
    return res.status(500).json({ error: "Erro no check-in." });
  }
};

// 6. Conclusão COM BIOMETRIA do Técnico e/ou Cliente (Check-out)
export const completeService = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { techValidated, clientValidated } = req.body;

  if (!techValidated || !clientValidated) {
    return res.status(403).json({ error: "Ambas as biometrias são necessárias para finalizar e liberar pagamento." });
  }

  try {
    // 1. Atualiza o status do serviço para Concluído
    const updatedService = await prisma.service.update({
      where: { id },
      data: { 
        status: "Concluído",
        checkOutAt: new Date(),
        biometricCheckOut: true 
      },
      include: { offers: true } // Traz as ofertas para sabermos o valor e o técnico
    });

    // 2. Localiza a oferta que foi aceita para este serviço
    const acceptedOffer = updatedService.offers.find(o => o.status === "Aceito");

    if (acceptedOffer) {
      // 3. Adiciona o valor à carteira (Wallet) do técnico
      const wallet = await prisma.wallet.upsert({
        where: { userId: acceptedOffer.technicianId },
        update: { balance: { increment: acceptedOffer.value } },
        create: { 
          userId: acceptedOffer.technicianId, 
          balance: acceptedOffer.value 
        }
      });

      // 4. Registra a transação no extrato Get.Cash
      await prisma.cashTransaction.create({
        data: {
          walletId: wallet.id,
          amount: acceptedOffer.value,
          type: "CREDIT",
          description: `Recebimento: Serviço de ${updatedService.type}`
        }
      });
    }

    return res.json({ 
      message: "Serviço finalizado e pagamento creditado na carteira do técnico!", 
      updatedService 
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao processar a conclusão e o pagamento." });
  }
};

// 7. Cliente avalia o prestador após a conclusão (Tela 8.2 Final)
export const rateService = async (req: Request, res: Response) => {
  const { serviceId, stars, comment, tags, clientId, technicianId } = req.body;

  try {
    // 1. Criamos a avaliação vinculada ao serviço
    const rating = await prisma.rating.create({
      data: {
        serviceId,
        stars: parseInt(stars), // 1 a 5 estrelas
        comment,
        tags, // Ex: "Profissional, Educado"
      }
    });

    // 2. Atualizamos o status do serviço para "Avaliado" (Último ícone da barra)
    await prisma.service.update({
      where: { id: serviceId },
      data: { status: "Avaliado" }
    });

    return res.status(201).json({ message: "Obrigado pelo seu feedback!", rating });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao enviar avaliação." });
  }
};

// 8. Cancelamento de serviço pelo Cliente ou Técnico
export const cancelService = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { reason, canceledBy } = req.body; // canceledBy: "CLIENTE" ou "TECNICO"

  try {
    const service = await prisma.service.findUnique({
      where: { id },
      include: { offers: true, rating: true } // Trazemos ofertas para saber valores
    });

    if (!service) return res.status(404).json({ error: "Serviço não encontrado." });

    if (service.status === "Concluído") {
      return res.status(400).json({ error: "Não é possível cancelar um serviço já concluído." });
    }

    // Lógica de Multa/Estorno
    let refundStatus = "Total";
    if (service.status === "Em Andamento" && canceledBy === "CLIENTE") {
      // Exemplo: Se o cliente cancela com o técnico no local, cobrança de taxa?
      refundStatus = "Parcial (Multa aplicada)";
    }

    // 1. Atualiza o status do serviço
    await prisma.service.update({
      where: { id },
      data: {
        status: "Cancelado",
        description: service.description + ` | Cancelado por ${canceledBy}: ${reason}`
      }
    });

    // 2. Se houver pagamento processado, registra a necessidade de estorno
    const payment = await prisma.payment.findUnique({ where: { serviceId: id } });
    
    if (payment && payment.status === "Pago") {
      await prisma.payment.update({
        where: { serviceId: id },
        data: { status: `Estornado (${refundStatus})` }
      });
      
      // AQUI: Integraria com o Gateway (Stripe/Iugu) para devolver a grana no cartão
    }

    return res.json({ 
      message: "Serviço cancelado com sucesso.", 
      refundStatus 
    });

  } catch (error) {
    return res.status(500).json({ error: "Erro ao cancelar serviço." });
  }
};

// GET /mobile/services (Meus Serviços - Histórico)
export const getUserServices = async (req: Request, res: Response) => {
  const { userId } = req.query; // ?userId=123
  try {
    const services = await prisma.serviceRequest.findMany({
      where: { clientId: String(userId) },
      include: { technician: { select: { name: true, photo: true } } },
      orderBy: { createdAt: 'desc' }
    });
    return res.json(services);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar serviços." });
  }
};

// GET /mobile/services/:id (Detalhes)
export const getServiceDetails = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const service = await prisma.serviceRequest.findUnique({
      where: { id },
      include: { 
        technician: true, 
        photos: true,
        offers: true 
      }
    });
    return res.json(service);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar detalhes do serviço." });
  }
};