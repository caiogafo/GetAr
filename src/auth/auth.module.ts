import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma.service';
import { JwtModule } from '@nestjs/jwt';
import { ProfileModule } from '../profile/profile.module';
import { JwtAuthGuard } from './jwt.guard';

@Module({
  imports: [
    ProfileModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev',
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PrismaService, JwtAuthGuard],
  exports: [JwtModule, JwtAuthGuard],
})
export class AuthModule {}