import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma.service';
import { JwtModule } from '@nestjs/jwt';
import { ProfileModule } from '../profile/profile.module';

@Module({
  imports: [
    ProfileModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev', // Mesma chave do seu código antigo
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PrismaService], // <--- Adicione PrismaService aqui
})
export class AuthModule {}