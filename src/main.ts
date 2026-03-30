import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { SWAGGER_API_DESCRIPTION } from './swagger/swagger-document';

dotenv.config();

async function bootstrap() {
  const PORT = process.env.PORT || 3000;
  let app: NestExpressApplication;

  // --- 1. CONFIGURAÇÃO DO SSL (HTTPS) OU HTTP ---
  if (process.env.ACTIVATE_SSL_CERTIFICATE === 'YES') {
    try {
      const caPath = process.env.SSL_CA;

      const httpsOptions = {
        key: fs.readFileSync(process.env.SSL_KEY || './secrets/privkey.pem'),
        cert: fs.readFileSync(process.env.SSL_CERT || './secrets/fullchain.pem'),
        ...(caPath
          ? {
              ca: fs.readFileSync(caPath),
            }
          : {}),
      };

      app = await NestFactory.create<NestExpressApplication>(AppModule, { httpsOptions });
      console.log('🔒 HTTPS (SSL) Ativado no NestJS');
    } catch (error) {
      console.error('❌ Erro ao carregar certificados SSL:', error);
      process.exit(1);
    }
  } else {
    app = await NestFactory.create<NestExpressApplication>(AppModule);
    console.log('⚠️ Rodando em modo HTTP (Sem SSL)');
  }

  // --- 1b. PASTA UPLOADS PÚBLICA (para URLs retornadas pelo POST /mobile/upload) ---
  app.useStaticAssets(join(__dirname, '..', 'uploads'), { prefix: '/uploads/' });

  // --- 2. HABILITAR CORS (CRUCIAL PARA NGROK/MOBILE) ---
  app.enableCors({
    origin: '*', // Libera acesso de qualquer lugar (Ngrok, App, Emulador)
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // --- 3. VALIDAÇÃO GLOBAL (PARA OS DTOs FUNCIONAREM) ---
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  // --- 4. CONFIGURAÇÃO DO SWAGGER ---
  const config = new DocumentBuilder()
    .setTitle('Get Air API')
    .setDescription(SWAGGER_API_DESCRIPTION)
    .setVersion('1.0')
    .addBearerAuth()
    .addServer('/') // <--- IMPORTANTE: Faz o Swagger funcionar via Ngrok (caminho relativo)
    .addTag('📱 MOBILE - AUTH', 'Cadastro, login, verificação por e-mail (4 dígitos), recuperação de senha, perfil, login social e biometria.')
    .addTag('📱 MOBILE - UPLOAD', 'Envio de uma foto por requisição (multipart). Retorna URL pública ou S3.')
    .addTag('📱 MOBILE - ENDEREÇO', 'CRUD de endereços do cliente; geolocalização para fluxo On Demand.')
    .addTag('📱 MOBILE - NOTIFICAÇÕES', 'Listagem de notificações, marcar como lida e token FCM para push.')
    .addTag('📱 MOBILE - SERVIÇOS', 'Pedidos de serviço: agendamento com orçamentos, On Demand, ofertas, recibo PDF e ciclo completo do atendimento.')
    .addTag('📱 MOBILE - PMOC', 'Contratos PMOC: etapas, propostas, assinatura e cancelamento.')
    .addTag('📱 MOBILE - PAGAMENTO', 'Integração Mercado Pago e cartões salvos.')
    .addTag('📱 MOBILE - CARTEIRA (GET.CASH)', 'Saldo e extrato da carteira digital do usuário.')
    .addTag('📱 MOBILE - PLANOS', 'Planos de assinatura, assinatura, cancelamento e checagem de features.')
    .addTag('📱 MOBILE - SUPORTE', 'FAQ, contato, termos e privacidade.')
    .addTag('👷 MOBILE - TÉCNICOS', 'Primeiro acesso, listas de serviços, mapa, atividades e documentação.')
    .addTag('📱 MOBILE - PERFIS', 'Múltiplos perfis (cliente/técnico) por usuário.')
    .addTag('📱 MOBILE - CHAT', 'Salas e mensagens entre cliente e técnico vinculadas a serviço ou PMOC.')
    .addTag('📱 MOBILE - CARTÕES', 'Cartões salvos do usuário (JWT).')
    .addTag('👮 PAINEL ADMIN', 'Dashboard, clientes, técnicos, solicitações, PMOC gerencial, financeiro e tipos de serviço GetAR. Requer JWT + role ADMIN.')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, document);

  // --- 5. RODAR O SERVIDOR ---
  // '0.0.0.0' garante que o servidor ouça em todas as interfaces de rede
  await app.listen(PORT, '0.0.0.0');
  
  console.log(`🚀 Servidor NestJS rodando na porta ${PORT}`);
  console.log(`📄 Swagger local: http://localhost:${PORT}/api-docs`);
}
bootstrap();