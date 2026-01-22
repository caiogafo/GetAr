import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerJsDoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import path from 'path';

// 1. Importações dos Controllers (Certifique-se que os nomes das funções batem nos arquivos)
import * as adminController from './controllers/adminController';
import * as authController from './controllers/authController';
import { upload } from './config/multer'; 
import * as techController from './controllers/techController';
import * as pmocController from './controllers/pmocController';
import * as serviceController from './controllers/serviceController';
import * as paymentController from './controllers/paymentController';
import * as cashController from './controllers/cashController';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 2. Middlewares Base
app.use(cors()); 
app.use(express.json()); 
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 3. Configuração do Swagger
const swaggerOptions = {
  swaggerDefinition: {
    openapi: '3.0.0',
    info: {
      title: 'Get Air - API Gerencial',
      version: '1.0.0',
      description: 'Documentação das rotas para o sistema Web Gerencial e Mobile',
    },
    servers: [{ url: `http://localhost:${PORT}` }],
    paths: {
      "/health": {
        "get": {
          "tags": ["Sistema"],
          "summary": "Verifica saúde do sistema",
          "responses": { "200": { "description": "Sistema online" } }
        }
      },
      "/admin/dashboard": {
        "get": {
          "tags": ["Admin - Gerencial"],
          "summary": "Dados do dashboard administrativo",
          "responses": { "200": { "description": "Dados do dashboard" } }
        }
      },
      "/admin/clients": {
        "get": {
          "tags": ["Admin - Gerencial"],
          "summary": "Lista clientes com busca opcional",
          "parameters": [
            { "in": "query", "name": "search", "required": false, "schema": { "type": "string" }, "description": "Busca por nome, email, documento ou telefone" }
          ],
          "responses": { "200": { "description": "Lista de clientes" } }
        }
      },
      "/admin/clients/{id}": {
        "get": {
          "tags": ["Admin - Gerencial"],
          "summary": "Detalhes de um cliente",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Detalhes do cliente" } }
        }
      },
      "/admin/technicians": {
        "get": {
          "tags": ["Admin - Gerencial"],
          "summary": "Lista todos os técnicos",
          "responses": { "200": { "description": "Lista de técnicos" } }
        }
      },
      "/admin/faq": {
        "get": {
          "tags": ["Admin - Gerencial"],
          "summary": "Lista perguntas frequentes",
          "responses": { "200": { "description": "Lista de FAQs" } }
        },
        "post": {
          "tags": ["Admin - Gerencial"],
          "summary": "Cria uma nova FAQ",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "question": { "type": "string" },
                    "answer": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "FAQ criada" } }
        }
      },
      "/admin/finance/refund/{id}": {
        "patch": {
          "tags": ["Admin - Gerencial"],
          "summary": "Estorna uma transação",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Transação estornada" } }
        }
      },
      "/mobile/register": {
        "post": {
          "tags": ["Mobile - Auth"],
          "summary": "Registra um novo usuário",
          "requestBody": {
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "photo": { "type": "string", "format": "binary" },
                    "name": { "type": "string" },
                    "email": { "type": "string" },
                    "password": { "type": "string" },
                    "document": { "type": "string" },
                    "phone": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "Usuário criado" } }
        }
      },
      "/mobile/login": {
        "post": {
          "tags": ["Mobile - Auth"],
          "summary": "Login do usuário",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "email": { "type": "string" },
                    "password": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Login realizado" } }
        }
      },
      "/mobile/verify-token": {
        "post": {
          "tags": ["Mobile - Auth"],
          "summary": "Verifica token de autenticação",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "token": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Token válido" } }
        }
      },
      "/mobile/update-password": {
        "patch": {
          "tags": ["Mobile - Auth"],
          "summary": "Atualiza senha do usuário",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "userId": { "type": "string" },
                    "oldPassword": { "type": "string" },
                    "newPassword": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Senha atualizada" } }
        }
      },
      "/mobile/profile/{id}": {
        "get": {
          "tags": ["Mobile - Auth"],
          "summary": "Busca perfil do usuário",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Perfil do usuário" } }
        }
      },
      "/mobile/techs/nearby": {
        "get": {
          "tags": ["Mobile - Serviços"],
          "summary": "Busca técnicos próximos",
          "responses": { "200": { "description": "Lista de técnicos próximos" } }
        }
      },
      "/mobile/services/request": {
        "post": {
          "tags": ["Mobile - Serviços"],
          "summary": "Cria um novo pedido de serviço",
          "requestBody": {
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "clientId": { "type": "string" },
                    "type": { "type": "string" },
                    "description": { "type": "string" },
                    "scheduledDate": { "type": "string" },
                    "period": { "type": "string" },
                    "startTime": { "type": "string" },
                    "photos": { "type": "array", "items": { "type": "string", "format": "binary" } }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "Pedido criado" } }
        }
      },
      "/mobile/services/{serviceId}/offers": {
        "get": {
          "tags": ["Mobile - Serviços"],
          "summary": "Lista orçamentos de um serviço",
          "parameters": [{ "in": "path", "name": "serviceId", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Lista de orçamentos" } }
        }
      },
      "/mobile/services/accept/{offerId}": {
        "patch": {
          "tags": ["Mobile - Serviços"],
          "summary": "Aceita um orçamento",
          "parameters": [{ "in": "path", "name": "offerId", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Orçamento aceito" } }
        }
      },
      "/mobile/services/arrive/{id}": {
        "patch": {
          "tags": ["Mobile - Serviços"],
          "summary": "Confirma chegada do técnico (com biometria)",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "biometricValidated": { "type": "boolean" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Chegada confirmada" } }
        }
      },
      "/mobile/services/complete/{id}": {
        "patch": {
          "tags": ["Mobile - Serviços"],
          "summary": "Finaliza serviço (com biometria)",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "techValidated": { "type": "boolean" },
                    "clientValidated": { "type": "boolean" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Serviço finalizado" } }
        }
      },
      "/mobile/services/rate": {
        "post": {
          "tags": ["Mobile - Serviços"],
          "summary": "Avalia um serviço",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "serviceId": { "type": "string" },
                    "stars": { "type": "integer" },
                    "comment": { "type": "string" },
                    "tags": { "type": "string" },
                    "clientId": { "type": "string" },
                    "technicianId": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "Avaliação criada" } }
        }
      },
      "/mobile/payments/process": {
        "post": {
          "tags": ["Mobile - Financeiro"],
          "summary": "Processa um pagamento",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "serviceId": { "type": "string" },
                    "cardId": { "type": "string" },
                    "amount": { "type": "number" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "Pagamento processado" } }
        }
      },
      "/mobile/cards": {
        "post": {
          "tags": ["Mobile - Financeiro"],
          "summary": "Salva um cartão",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "userId": { "type": "string" },
                    "cardNumber": { "type": "string" },
                    "cardHolder": { "type": "string" },
                    "expiryDate": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "Cartão salvo" } }
        }
      },
      "/mobile/cards/{userId}": {
        "get": {
          "tags": ["Mobile - Financeiro"],
          "summary": "Lista cartões do usuário",
          "parameters": [{ "in": "path", "name": "userId", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Lista de cartões" } }
        }
      },
      "/mobile/cash/statement/{userId}": {
        "get": {
          "tags": ["Mobile - Get.Cash"],
          "summary": "Extrato de saldo e transações",
          "parameters": [{ "in": "path", "name": "userId", "required": true, "schema": { "type": "string" } }],
          "responses": { "200": { "description": "Extrato do usuário" } }
        }
      },
      "/mobile/pmoc/step1": {
        "post": {
          "tags": ["Mobile - PMOC"],
          "summary": "Cria solicitação PMOC - Etapa 1",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "userId": { "type": "string" },
                    "cnpj": { "type": "string" },
                    "companyName": { "type": "string" },
                    "cep": { "type": "string" },
                    "address": { "type": "string" },
                    "number": { "type": "string" },
                    "neighborhood": { "type": "string" },
                    "city": { "type": "string" },
                    "state": { "type": "string" },
                    "contractDuration": { "type": "string" },
                    "maintenanceType": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "201": { "description": "PMOC criado" } }
        }
      },
      "/mobile/pmoc/step2/{id}": {
        "patch": {
          "tags": ["Mobile - PMOC"],
          "summary": "Finaliza solicitação PMOC - Etapa 2",
          "parameters": [{ "in": "path", "name": "id", "required": true, "schema": { "type": "string" } }],
          "requestBody": {
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "photos": { "type": "array", "items": { "type": "string", "format": "binary" } },
                    "observations": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": { "200": { "description": "PMOC finalizado" } }
        }
      }
    }
  },
  apis: [], 
};

const swaggerDocs = swaggerJsDoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

// ==========================================
// 4. DEFINIÇÃO DAS ROTAS (Aqui é onde o erro de função acontece)
// ==========================================

// Saúde do Sistema
app.get('/health', (req, res) => {
  res.json({ status: "OK", message: "Get Air API Online" });
});

// Admin / Gerencial
app.get('/admin/dashboard', adminController.getDashboardData);
app.get('/admin/clients', adminController.getClientsWithSearch);
app.get('/admin/clients/:id', adminController.getClientDetails);
app.get('/admin/technicians', adminController.getAllTechnicians);
app.get('/admin/faq', adminController.getFAQ);
app.post('/admin/faq', adminController.createFAQ);
app.patch('/admin/finance/refund/:id', adminController.refundTransaction);

// Mobile - Auth e Perfil
app.post('/mobile/register', upload.single('photo'), authController.registerUser);
app.post('/mobile/login', authController.login);
app.post('/mobile/verify-token', authController.verifyToken);
app.patch('/mobile/update-password', authController.updatePassword);
app.get('/mobile/profile/:id', authController.getUserProfile);

// Mobile - Serviços e Fluxo de Atendimento
app.get('/mobile/techs/nearby', techController.getNearbyTechs);
app.post('/mobile/services/request', upload.array('photos', 10), serviceController.createServiceRequest);
app.get('/mobile/services/:serviceId/offers', serviceController.getServiceOffers);
app.patch('/mobile/services/accept/:offerId', serviceController.acceptOffer);

// Execução e Biometria
app.patch('/mobile/services/arrive/:id', serviceController.confirmArrival);
app.patch('/mobile/services/complete/:id', serviceController.completeService);
app.post('/mobile/services/rate', serviceController.rateService);

// Mobile - Financeiro e Cartões
app.post('/mobile/payments/process', paymentController.processPayment);
app.post('/mobile/cards', paymentController.saveCard);
app.get('/mobile/cards/:userId', paymentController.getUserCards);
app.get('/mobile/cash/statement/:userId', cashController.getWalletStatement);

// Mobile - PMOC
app.post('/mobile/pmoc/step1', pmocController.createPmocInitial);
app.patch('/mobile/pmoc/step2/:id', upload.array('photos', 10), pmocController.finishPmocRequest);

// ==========================================
// 5. INICIALIZAÇÃO (APENAS UM LISTEN NO FINAL)
// ==========================================
app.listen(PORT, () => {
  console.log(`🚀 Servidor Get Air rodando na porta ${PORT}`);
  console.log(`Docs em http://localhost:${PORT}/api-docs`);
});

app.patch('/mobile/services/cancel/:id', serviceController.cancelService);
app.get('/mobile/pmoc/available', pmocController.getAvailablePmocs);
app.post('/mobile/pmoc/offer', pmocController.makePmocOffer);