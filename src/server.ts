import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { prisma } from './lib/prisma';
import * as adminController from './controllers/adminController';

// Configura as variáveis de ambiente
dotenv.config();

const app = express();

// Middlewares
app.use(cors()); // Permite acesso do Web Gerencial e do App Android
app.use(express.json()); // Habilita o recebimento de JSON no corpo das requisições

/**
 * ROTAS DE SAÚDE
 */
app.get('/health', (req, res) => {
  res.json({ 
    status: "OK", 
    message: "Get Air API Online",
    timestamp: new Date().toISOString() 
  });
});

/**
 * ROTAS WEB GERENCIAL (ADMIN) - Baseado no Figma
 */

// Dashboard: Totalizadores para os cards do Painel
app.get('/admin/dashboard', adminController.getDashboardData);

// Clientes: Listagem com busca e Cadastro
app.get('/admin/clients', async (req, res) => {
  const { search } = req.query;
  try {
    const clients = await prisma.client.findMany({
      where: search ? {
        OR: [
          { name: { contains: String(search) } },
          { document: { contains: String(search) } },
          { email: { contains: String(search) } }
        ]
      } : {},
      orderBy: { name: 'asc' }
    });
    res.json(clients);
  } catch (error) {
    res.status(500).json({ error: "Erro ao listar clientes" });
  }
});

app.post('/admin/clients', adminController.createClient);

/**
 * ROTAS DE TÉCNICOS (Módulo Solicitação)
 */

// Listar Técnicos
app.get('/technicians', async (req, res) => {
  try {
    const techs = await prisma.technician.findMany();
    res.json(techs);
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar técnicos" });
  }
});

// Criar/Sincronizar Técnico
app.post('/technicians', async (req, res) => {
  const { name, auvoId } = req.body;
  try {
    const newTech = await prisma.technician.create({
      data: { name, auvoId }
    });
    res.status(201).json(newTech);
  } catch (error) {
    res.status(400).json({ error: "Erro ao criar técnico. Verifique se o auvoId é único." });
  }
});

/**
 * ROTAS DE CURSOS (Módulo Vendas)
 */
app.get('/courses', async (req, res) => {
  try {
    const courses = await prisma.course.findMany();
    res.json(courses);
  } catch (error) {
    res.status(500).json({ error: "Erro ao buscar cursos" });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Servidor Get Air rodando na porta ${PORT}`);
});

app.get('/admin/clients/:id', adminController.getClientDetails);
app.get('/admin/technicians', adminController.getAllTechnicians);
app.get('/admin/technicians/:id', adminController.getTechnicianDetails);
app.get('/admin/faq', adminController.getFAQ);
app.post('/admin/faq', adminController.createFAQ);
app.patch('/admin/finance/refund/:id', adminController.refundTransaction);