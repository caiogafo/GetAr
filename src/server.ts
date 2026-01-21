import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerJsDoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { prisma } from './lib/prisma';
import * as adminController from './controllers/adminController';
import * as authController from './controllers/authController';
import { upload } from './config/multer';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors()); 
app.use(express.json()); 

const swaggerOptions = {
  swaggerDefinition: {
    openapi: '3.0.0',
    info: {
      title: 'Get Air - API Gerencial',
      version: '1.0.0',
      description: 'Documentação das rotas para o sistema Web Gerencial',
    },
    servers: [{ url: `http://localhost:${PORT}` }],
    paths: {
      "/admin/dashboard": {
        "get": {
          "tags": ["Gerencial"],
          "summary": "Retorna os dados do Dashboard",
          "responses": { "200": { "description": "Sucesso" } }
        }
      },
      "/admin/clients": {
        "get": {
          "tags": ["Gerencial"],
          "summary": "Lista clientes com filtro",
          "responses": { "200": { "description": "Sucesso" } }
        }
      },
      "/admin/faq": {
        "get": { 
          "tags": ["Gerencial"],
          "summary": "Listar FAQ", 
          "responses": { "200": { "description": "Sucesso" } } 
        },
        "post": { 
          "tags": ["Gerencial"],
          "summary": "Criar FAQ", 
          "responses": { "201": { "description": "Criado" } } 
        }
      },
      "/mobile/register": {
        "post": {
          "tags": ["Mobile"],
          "summary": "Cria um novo usuário com foto de perfil",
          "description": "Esta rota utiliza multipart/form-data para permitir o upload da imagem de perfil.",
          "requestBody": {
            "content": {
              "multipart/form-data": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "role": { "type": "string", "example": "CLIENTE" },
                    "name": { "type": "string", "example": "Caio Gafo" },
                    "document": { "type": "string", "example": "12345678901" },
                    "email": { "type": "string", "example": "caio@exemplo.com" },
                    "password": { "type": "string", "example": "senha123" },
                    "phone": { "type": "string" },
                    "altPhone": { "type": "string" },
                    "cep": { "type": "string" },
                    "address": { "type": "string" },
                    "number": { "type": "string" },
                    "complement": { "type": "string" },
                    "neighborhood": { "type": "string" },
                    "city": { "type": "string" },
                    "state": { "type": "string" },
                    "addressNickname": { "type": "string", "example": "Casa" },
                    "photo": {
                      "type": "string",
                      "format": "binary",
                      "description": "Arquivo de imagem (jpg, png, etc.)"
                    }
                  }
                }
              }
            }
          },
          "responses": {
            "201": { "description": "Usuário criado com sucesso e e-mail enviado." },
            "400": { "description": "Dados inválidos ou usuário já existe." }
          }
        }
      },
      "/mobile/login": {
        "post": {
          "tags": ["Mobile"],
          "summary": "Realiza o login do usuário",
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
          "responses": {
            "200": { "description": "Login realizado com sucesso." },
            "401": { "description": "Credenciais inválidas." }
          }
        }
      },
      "/mobile/verify-token": {
        "post": {
          "tags": ["Mobile"],
          "summary": "Valida o token enviado por e-mail",
          "requestBody": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "email": { "type": "string" },
                    "token": { "type": "string" }
                  }
                }
              }
            }
          },
          "responses": {
            "200": { "description": "Token validado." }
          }
        }
      },
      "/mobile/update-password": {
        "patch": {
          "tags": ["Mobile"],
          "summary": "Define a senha definitiva",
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
          "responses": {
            "200": { "description": "Senha atualizada." }
          }
        }
      }
    }
  },
  apis: [], 
};

const swaggerDocs = swaggerJsDoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

/**
 * @swagger
 * /health:
 * get:
 * tags:
 * - Sistema
 * summary: Verifica se a API está online
 * responses:
 * 200:
 * description: API operacional.
 */
app.get('/health', (req, res) => {
  res.json({ status: "OK", message: "Get Air API Online", timestamp: new Date().toISOString() });
});

/**
 * @swagger
 * /admin/dashboard:
 * get:
 * tags:
 * - Gerencial
 * summary: Retorna os dados do Dashboard
 * responses:
 * 200:
 * description: Dados carregados com sucesso.
 */
app.get('/admin/dashboard', adminController.getDashboardData);

/**
 * @swagger
 * /admin/clients:
 * get:
 * tags:
 * - Gerencial
 * summary: Lista clientes com filtro de busca
 * parameters:
 * - in: query
 * name: search
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Lista de clientes encontrada.
 */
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

/**
 * @swagger
 * /admin/clients/{id}:
 * get:
 * tags:
 * - Gerencial
 * summary: Detalhes de um cliente específico
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Dados detalhados do cliente.
 */
app.get('/admin/clients/:id', adminController.getClientDetails);

/**
 * @swagger
 * /admin/technicians:
 * get:
 * tags:
 * - Gerencial
 * summary: Lista todos os técnicos cadastrados
 * responses:
 * 200:
 * description: Array de técnicos.
 */
app.get('/admin/technicians', adminController.getAllTechnicians);

/**
 * @swagger
 * /admin/faq:
 * get:
 * tags:
 * - Gerencial
 * summary: Listar FAQ
 * responses:
 * 200:
 * description: Sucesso ao listar FAQ.
 * post:
 * tags:
 * - Gerencial
 * summary: Criar FAQ
 * responses:
 * 201:
 * description: Pergunta criada com sucesso.
 */
app.get('/admin/faq', adminController.getFAQ);
app.post('/admin/faq', adminController.createFAQ);

/**
 * @swagger
 * /admin/finance/refund/{id}:
 * patch:
 * tags:
 * - Gerencial
 * summary: Estorna uma transação financeira
 * parameters:
 * - in: path
 * name: id
 * required: true
 * schema:
 * type: string
 * responses:
 * 200:
 * description: Transação marcada como estornada.
 */
app.patch('/admin/finance/refund/:id', adminController.refundTransaction);

app.listen(PORT, () => {
  console.log(`🚀 Servidor Get Air rodando na porta ${PORT}`);
  console.log(`Docs disponíveis em http://localhost:${PORT}/api-docs`);
});

app.post('/mobile/register', upload.single('photo'), authController.registerUser); // Única rota de registro com foto
app.post('/mobile/login', authController.login);
app.post('/mobile/verify-token', authController.verifyToken);
app.patch('/mobile/update-password', authController.updatePassword);

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.listen(PORT, () => {
  console.log(`🚀 Servidor Get Air rodando na porta ${PORT}`);
  console.log(`Docs disponíveis em http://localhost:${PORT}/api-docs`);
});