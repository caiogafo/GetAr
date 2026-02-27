import { Module } from '@nestjs/common';
import { PmocService } from './pmoc.service';
import { PmocController } from './pmoc.controller';
import { PrismaService } from '../prisma.service';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../auth/jwt.guard';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev',
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [PmocController],
  providers: [PmocService, PrismaService, JwtAuthGuard],
})
export class PmocModule {}