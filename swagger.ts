const swaggerAutogen = require('swagger-autogen');
const dotenv = require('dotenv');

dotenv.config();

const PORT = process.env.PORT || 3000;

const doc = {
  info: {
    title: 'Get Air - API Completa',
    version: '1.0.0',
    description: 'Documentação da API Get Air - Sistema de Serviços de Ar Condicionado',
    contact: {
      name: 'Get Air',
      email: 'support@getair.com.br'
    }
  },
  host: `localhost:${PORT}`,
  basePath: '/',
  schemes: ['http', 'https'],
  consumes: ['application/json', 'multipart/form-data'],
  produces: ['application/json'],
  securityDefinitions: {
    bearerAuth: {
      type: 'apiKey',
      name: 'Authorization',
      in: 'header',
      description: 'JWT Token para autenticação'
    }
  },
  tags: [
    {
      name: '🔧 SISTEMA',
      description: 'Rotas de saúde e status do sistema',
    },
    {
      name: '🌐 WEB - ADMIN',
      description: 'Painel administrativo e gerencial (Dashboard, Clientes, Técnicos, Financeiro, FAQ)',
    },
    {
      name: '📱 MOBILE - AUTH',
      description: 'Autenticação, registro e gerenciamento de perfil de usuário mobile',
    },
    {
      name: '📱 MOBILE - ENDEREÇO',
      description: 'Gerenciamento de endereços do usuário mobile',
    },
    {
      name: '📱 MOBILE - SERVIÇOS',
      description: 'Criação, busca e gerenciamento de serviços e orçamentos',
    },
    {
      name: '📱 MOBILE - PAGAMENTO',
      description: 'Processamento de pagamentos e gerenciamento de cartões',
    },
    {
      name: '📱 MOBILE - CARTEIRA (GET.CASH)',
      description: 'Saldo, extrato e transações da carteira digital Get.Cash',
    },
    {
      name: '📱 MOBILE - PMOC',
      description: 'Contratos PMOC, propostas e oportunidades para técnicos',
    },
    {
      name: '📱 MOBILE - PLANOS',
      description: 'Assinaturas, planos e histórico de contratações',
    },
    {
      name: '📱 MOBILE - SUPORTE',
      description: 'FAQ, ticket de suporte, contato e informações legais',
    },
  ],
};

const outputFile = './swagger.json';
const routes = ['./src/server.ts'];

swaggerAutogen({ openapi: '3.0.0' })(outputFile, routes, doc);
