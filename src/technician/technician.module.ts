import { Module } from '@nestjs/common';
import { TechnicianService } from './technician.service';
import { TechnicianController } from './technician.controller';
import { PrismaService } from '../prisma.service';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev',
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [TechnicianController],
  providers: [TechnicianService, PrismaService],
})
export class TechnicianModule {}