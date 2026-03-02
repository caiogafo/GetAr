import { Module } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { SubscriptionController } from './subscription.controller';
import { PrismaService } from '../prisma.service';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { Reflector } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev',
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [SubscriptionController],
  providers: [SubscriptionService, PrismaService, SubscriptionGuard, Reflector],
  exports: [SubscriptionGuard, SubscriptionService],
})
export class SubscriptionModule {}