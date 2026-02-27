import { Module } from '@nestjs/common';
import { ServiceRequestService } from './service-request.service';
import { ServiceRequestController } from './service-request.controller';
import { PrismaService } from '../prisma.service';
import { NotificationModule } from '../notification/notification.module';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../auth/jwt.guard';

@Module({
  imports: [
    NotificationModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'segredo-padrao-dev',
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [ServiceRequestController],
  providers: [ServiceRequestService, PrismaService, JwtAuthGuard],
})
export class ServiceRequestModule {}