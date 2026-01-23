import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import swaggerDocument from '../swagger.json';

// Controllers
import * as adminController from './controllers/adminController';
import * as authController from './controllers/authController';
import * as techController from './controllers/techController';
import * as pmocController from './controllers/pmocController';
import * as serviceController from './controllers/serviceController';
import * as paymentController from './controllers/paymentController';
import * as cashController from './controllers/cashController';
import * as subController from './controllers/subscriptionController';
import * as supportController from './controllers/supportController';
import * as addressController from './controllers/addressController';

// Configs
import { upload } from './config/multer'; 

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================
// 1. MIDDLEWARES BASE
// ==========================================
app.use(cors()); 
app.use(express.json()); 
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 2. Configuração do Swagger (Automático)
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// ==========================================
// 3. DEFINIÇÃO DAS ROTAS
// ==========================================

// ═══════════════════════════════════════════
// 🔧 SISTEMA - Health Check
// ═══════════════════════════════════════════
app.get('/health', (req, res) => {
  /* #swagger.tags = ['🔧 SISTEMA']
     #swagger.summary = 'Verifica saúde do sistema'
     #swagger.responses[200] = { description: 'Sistema online' } */
  res.json({ status: "OK", message: "Get Air API Online" });
});

// ═══════════════════════════════════════════
// 🌐 WEB - ADMIN (PAINEL GERENCIAL)
// ═══════════════════════════════════════════

app.get('/admin/dashboard', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Dashboard com dados gerenciais' */
  adminController.getDashboardData(req, res);
});

app.get('/admin/clients', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Lista clientes com busca'
     #swagger.parameters['search'] = { in: 'query', description: 'Busca por nome, email, documento ou telefone' } */
  adminController.getClientsWithSearch(req, res);
});

app.get('/admin/clients/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Detalhes de um cliente específico' */
  adminController.getClientDetails(req, res);
});

app.post('/admin/clients', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Criar novo cliente' */
  adminController.createClient(req, res);
});

app.patch('/admin/clients/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Atualizar dados do cliente' */
  adminController.updateClient(req, res);
});

app.delete('/admin/clients/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Deletar cliente' */
  adminController.deleteClient(req, res);
});

app.get('/admin/technicians', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Lista todos os técnicos' */
  adminController.getAllTechnicians(req, res);
});

app.get('/admin/technicians/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Detalhes de um técnico específico' */
  adminController.getTechnicianDetails(req, res);
});

app.patch('/admin/technicians/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Atualizar dados do técnico' */
  adminController.updateTechnician(req, res);
});

app.delete('/admin/technicians/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Deletar técnico' */
  adminController.deleteTechnician(req, res);
});

app.get('/admin/finance', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Tabela financeira com todas as transações' */
  adminController.getFinanceTable(req, res);
});

app.patch('/admin/finance/refund/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Estornar uma transação' */
  adminController.refundTransaction(req, res);
});

app.get('/admin/faq', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Listar perguntas frequentes' */
  adminController.getFAQ(req, res);
});

app.post('/admin/faq', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Criar nova FAQ' */
  adminController.createFAQ(req, res);
});

app.patch('/admin/faq/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Atualizar FAQ' */
  adminController.updateFAQ(req, res);
});

app.delete('/admin/faq/:id', (req, res) => {
  /* #swagger.tags = ['🌐 WEB - ADMIN']
     #swagger.summary = 'Deletar FAQ' */
  adminController.deleteFAQ(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - AUTENTICAÇÃO & PERFIL
// ═══════════════════════════════════════════

app.post('/mobile/register', upload.single('photo'), (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Registrar novo usuário' */
  authController.registerUser(req, res);
});

app.post('/mobile/login', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Login do usuário' */
  authController.login(req, res);
});

app.post('/mobile/verify-token', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Verificar validade do token' */
  authController.verifyToken(req, res);
});

app.patch('/mobile/update-password', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Atualizar senha do usuário' */
  authController.updatePassword(req, res);
});

app.get('/mobile/profile/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Buscar perfil do usuário' */
  authController.getUserProfile(req, res);
});

app.patch('/mobile/profile/:id', upload.single('photo'), (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - AUTH']
     #swagger.summary = 'Atualizar perfil do usuário' */
  authController.updateUserProfile(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - ENDEREÇO
// ═══════════════════════════════════════════

app.get('/mobile/address/:userId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - ENDEREÇO']
     #swagger.summary = 'Listar endereços do usuário' */
  addressController.getUserAddresses(req, res);
});

app.post('/mobile/address', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - ENDEREÇO']
     #swagger.summary = 'Adicionar novo endereço' */
  addressController.addAddress(req, res);
});

app.delete('/mobile/address/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - ENDEREÇO']
     #swagger.summary = 'Deletar endereço' */
  addressController.deleteAddress(req, res);
});

app.patch('/mobile/address/set-default', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - ENDEREÇO']
     #swagger.summary = 'Definir endereço como padrão' */
  addressController.setAsDefault(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - SERVIÇOS
// ═══════════════════════════════════════════

app.get('/mobile/techs/nearby', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Buscar técnicos próximos ao usuário' */
  techController.getNearbyTechs(req, res);
});

app.post('/mobile/services/request', upload.array('photos', 10), (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Criar novo pedido de serviço' */
  serviceController.createServiceRequest(req, res);
});

app.get('/mobile/services', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Listar serviços do usuário' */
  serviceController.getUserServices(req, res);
});

app.get('/mobile/services/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Detalhes de um serviço específico' */
  serviceController.getServiceDetails(req, res);
});

app.get('/mobile/services/:serviceId/offers', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Listar orçamentos de um serviço' */
  serviceController.getServiceOffers(req, res);
});

app.patch('/mobile/services/accept/:offerId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Aceitar orçamento' */
  serviceController.acceptOffer(req, res);
});

app.patch('/mobile/services/cancel/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Cancelar serviço' */
  serviceController.cancelService(req, res);
});

app.patch('/mobile/services/arrive/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Confirmar chegada do técnico (com biometria)' */
  serviceController.confirmArrival(req, res);
});

app.patch('/mobile/services/complete/:id', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Finalizar serviço (com biometria)' */
  serviceController.completeService(req, res);
});

app.post('/mobile/services/rate', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SERVIÇOS']
     #swagger.summary = 'Avaliar um serviço realizado' */
  serviceController.rateService(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - PAGAMENTO
// ═══════════════════════════════════════════

app.post('/mobile/payments/process', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PAGAMENTO']
     #swagger.summary = 'Processar pagamento' */
  paymentController.processPayment(req, res);
});

app.post('/mobile/cards', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PAGAMENTO']
     #swagger.summary = 'Salvar novo cartão' */
  paymentController.saveCard(req, res);
});

app.get('/mobile/cards/:userId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PAGAMENTO']
     #swagger.summary = 'Listar cartões do usuário' */
  paymentController.getUserCards(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - CARTEIRA (GET.CASH)
// ═══════════════════════════════════════════

app.get('/mobile/cash/balance/:userId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - CARTEIRA (GET.CASH)']
     #swagger.summary = 'Consultar saldo da carteira' */
  cashController.getBalance(req, res);
});

app.get('/mobile/cash/statement/:userId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - CARTEIRA (GET.CASH)']
     #swagger.summary = 'Extrato de saldo e transações' */
  cashController.getWalletStatement(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - PMOC (CONTRATOS)
// ═══════════════════════════════════════════

app.post('/mobile/pmoc/step1', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Criar solicitação PMOC - Etapa 1' */
  pmocController.createPmocInitial(req, res);
});

app.patch('/mobile/pmoc/step2/:id', upload.array('photos', 10), (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Finalizar solicitação PMOC - Etapa 2' */
  pmocController.finishPmocRequest(req, res);
});

app.get('/mobile/pmoc/available', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Mural de oportunidades PMOC disponíveis' */
  pmocController.getAvailablePmocs(req, res);
});

app.post('/mobile/pmoc/offer', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Técnico envia proposta para PMOC' */
  pmocController.makePmocOffer(req, res);
});

app.get('/mobile/pmoc/:id/offers', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Cliente vê propostas para seu PMOC' */
  pmocController.getPmocOffers(req, res);
});

app.patch('/mobile/pmoc/accept/:offerId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PMOC']
     #swagger.summary = 'Cliente aceita proposta PMOC' */
  pmocController.acceptPmocOffer(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - PLANOS
// ═══════════════════════════════════════════

app.get('/mobile/plans', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PLANOS']
     #swagger.summary = 'Listar planos disponíveis (Básico, Business)' */
  subController.getPlans(req, res);
});

app.post('/mobile/subscribe', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PLANOS']
     #swagger.summary = 'Assinar um plano' */
  subController.subscribeToPlan(req, res);
});

app.get('/mobile/subscription/:userId', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - PLANOS']
     #swagger.summary = 'Ver meu plano e histórico de assinaturas' */
  subController.getMySubscription(req, res);
});

// ═══════════════════════════════════════════
// 📱 MOBILE - SUPORTE
// ═══════════════════════════════════════════

app.get('/mobile/faq', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SUPORTE']
     #swagger.summary = 'Listar perguntas frequentes' */
  supportController.getMobileFAQs(req, res);
});

app.post('/mobile/contact', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SUPORTE']
     #swagger.summary = 'Enviar ticket de suporte' */
  supportController.createSupportTicket(req, res);
});

app.get('/mobile/legal', (req, res) => {
  /* #swagger.tags = ['📱 MOBILE - SUPORTE']
     #swagger.summary = 'Termos e Privacidade' */
  supportController.getLegalText(req, res);
});

// ==========================================
// 4. INICIALIZAÇÃO DO SERVIDOR
// ==========================================
app.listen(PORT, () => {
  console.log(`🚀 Servidor Get Air rodando na porta ${PORT}`);
  console.log(`Docs em http://localhost:${PORT}/api-docs`);
});