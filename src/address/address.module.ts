import { Module } from '@nestjs/common';
import { AddressService } from './address.service';
import { AddressController } from './address.controller';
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
  controllers: [AddressController],
  providers: [AddressService, PrismaService, JwtAuthGuard],
})
export class AddressModule {}