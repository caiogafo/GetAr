import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { sendPushNotification } from '../services/pushService'; // Certifique-se de ter criado esse arquivo na etapa anterior

// 1. Criar Solicitação de Serviço (Com Upload de Fotos S3/Local)
export const createServiceRequest = async (req: Request, res: Response) => {
  const { clientId, type, description, scheduledDate, period, startTime } = req.body;
  const files = req.files as Express.Multer.File[]; // Fotos enviadas

  try {
    // LÓGICA DA FOTO (S3 ou Local)
    // Se tiver .location (AWS), usa. Se não, usa .filename (Local).
    let photoData = [];
    if (files && files.length > 0) {
      photoData = files.map((file: any) => ({
        url: file.location || file.filename
      }));
    }

    const service = await prisma.serviceRequest.create({
      data: {
        clientId,
        type,
        description,
        scheduledDate: scheduledDate ? new Date(scheduledDate) : null,
        period,
        startTime,
        status: "Pendente",
        photos: {
            create: photoData // Cria as fotos na tabela relacionada
        }
      }
    });

    return res.status(201).json({ message: "Serviço solicitado com sucesso!", service });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao solicitar serviço." });
  }
};

// 2. Histórico: Meus Serviços (Cliente)
export const getUserServices = async (req: Request, res: Response) => {
  const { userId } = req.query; // Pega ?userId=... da URL

  if (!userId) return res.status(400).json({ error: "UserId obrigatório" });

  try {
    const services = await prisma.serviceRequest.findMany({
      where: { clientId: String(userId) },
      include: { 
        technician: { select: { name: true, photo: true } } // Mostra quem atendeu
      },
      orderBy: { createdAt: 'desc' }
    });
    return res.json(services);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar serviços." });
  }
};

// 3. Detalhes do Serviço
export const getServiceDetails = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const service = await prisma.serviceRequest.findUnique({
      where: { id },
      include: { 
        technician: true, 
        photos: true,
        offers: {
            include: { technician: true }
        } 
      }
    });
    return res.json(service);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar detalhes." });
  }
};

// 4. Listar Ofertas (Orçamentos) para um serviço
export const getServiceOffers = async (req: Request, res: Response) => {
    const { serviceId } = req.params;
    try {
        const offers = await prisma.serviceOffer.findMany({
            where: { serviceRequestId: serviceId },
            include: { technician: true }
        });
        return res.json(offers);
    } catch (error) {
        return res.status(500).json({ error: "Erro ao buscar ofertas." });
    }
};

// 5. Aceitar uma Oferta (E avisar o Cliente via Push)
export const acceptOffer = async (req: Request, res: Response) => {
    const { offerId } = req.params;
  
    try {
      // Busca a oferta selecionada
      const selectedOffer = await prisma.serviceOffer.findUnique({ where: { id: offerId } });
      if (!selectedOffer) return res.status(404).json({ error: "Oferta não encontrada." });
  
      const serviceId = selectedOffer.serviceRequestId;
  
      // Atualiza o serviço com o técnico escolhido e valor
      const updatedService = await prisma.serviceRequest.update({
        where: { id: serviceId },
        data: {
          technicianId: selectedOffer.technicianId,
          price: selectedOffer.value,
          status: "Aceito" // Aguardando Técnico ir ao local
        },
        include: { client: true } // Traz o cliente para pegar o token de push
      });
  
      // Rejeita as outras ofertas automaticamente
      await prisma.serviceOffer.updateMany({
        where: { serviceRequestId: serviceId, NOT: { id: offerId } },
        data: { status: "Rejeitado" }
      });
  
      await prisma.serviceOffer.update({
        where: { id: offerId },
        data: { status: "Aceito" }
      });

      // NOTIFICAÇÃO PUSH: Avisa o cliente que deu tudo certo
      if (updatedService.client?.deviceToken) {
          await sendPushNotification(
              updatedService.client.deviceToken,
              "Técnico Confirmado! 🛠️",
              "O técnico foi agendado. Aguarde a chegada."
          );
      }
  
      return res.json({ message: "Orçamento aceito com sucesso!" });
    } catch (error) {
      return res.status(500).json({ error: "Erro ao aceitar oferta." });
    }
  };

// 6. Cancelar Serviço
export const cancelService = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        await prisma.serviceRequest.update({
            where: { id },
            data: { status: "Cancelado" }
        });
        return res.json({ message: "Serviço cancelado." });
    } catch (error) {
        return res.status(500).json({ error: "Erro ao cancelar." });
    }
};

// 7. Técnico chegou (Biometria)
export const confirmArrival = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { biometricValidated } = req.body; // Simulado do front

    try {
        if (!biometricValidated) return res.status(400).json({ error: "Biometria falhou." });

        await prisma.serviceRequest.update({
            where: { id },
            data: { status: "Em Andamento" }
        });
        return res.json({ message: "Chegada confirmada. Serviço iniciado." });
    } catch (error) {
        return res.status(500).json({ error: "Erro ao confirmar chegada." });
    }
};

// 8. Finalizar Serviço
export const completeService = async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
        await prisma.serviceRequest.update({
            where: { id },
            data: { status: "Concluído", finishedAt: new Date() }
        });
        return res.json({ message: "Serviço finalizado com sucesso." });
    } catch (error) {
        return res.status(500).json({ error: "Erro ao finalizar." });
    }
};

// 9. Avaliar
export const rateService = async (req: Request, res: Response) => {
    const { serviceId, stars, comment, clientId, technicianId } = req.body;
    try {
        await prisma.rating.create({
            data: { serviceId, stars, comment, clientId, technicianId }
        });
        return res.status(201).json({ message: "Avaliação enviada!" });
    } catch (error) {
        return res.status(500).json({ error: "Erro ao avaliar." });
    }
};