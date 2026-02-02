import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import * as fs from 'fs';
import * as dotenv from 'dotenv';

dotenv.config();

async function bootstrap() {
  const PORT = process.env.PORT || 3000;
  let app;

  // --- 1. CONFIGURAÇÃO DO SSL (HTTPS) OU HTTP ---
  if (process.env.ACTIVATE_SSL_CERTIFICATE === 'YES') {
    try {
      const httpsOptions = {
        key: fs.readFileSync(process.env.SSL_KEY || './secrets/privkey.pem'),
        cert: fs.readFileSync(process.env.SSL_CERT || './secrets/fullchain.pem'),
      };

      app = await NestFactory.create(AppModule, { httpsOptions });
      console.log('🔒 HTTPS (SSL) Ativado no NestJS');
    } catch (error) {
      console.error('❌ Erro ao carregar certificados SSL:', error);
      process.exit(1);
    }
  } else {
    // Modo HTTP Normal (Ideal para Ngrok)
    app = await NestFactory.create(AppModule);
    console.log('⚠️ Rodando em modo HTTP (Sem SSL)');
  }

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
    .setDescription('API migrada para NestJS')
    .setVersion('1.0')
    .addBearerAuth()
    .addServer('/') // <--- IMPORTANTE: Faz o Swagger funcionar via Ngrok (caminho relativo)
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