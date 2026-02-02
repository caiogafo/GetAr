import { Module } from '@nestjs/common';
import { PmocService } from './pmoc.service';
import { PmocController } from './pmoc.controller';
import { PrismaService } from '../prisma.service';

@Module({
  controllers: [PmocController],
  providers: [PmocService, PrismaService],
})
export class PmocModule {}