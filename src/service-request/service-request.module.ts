import { Module } from '@nestjs/common';
import { ServiceRequestService } from './service-request.service';
import { ServiceRequestController } from './service-request.controller';
import { PrismaService } from '../prisma.service';
import { NotificationModule } from '../notification/notification.module'; // <--- Importamos o arquivo

@Module({
  imports: [NotificationModule], // <--- "Avisamos" que este módulo usa notificações
  controllers: [ServiceRequestController],
  providers: [ServiceRequestService, PrismaService],
})
export class ServiceRequestModule {}