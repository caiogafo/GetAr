import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthModule } from './auth/auth.module';
import { AddressModule } from './address/address.module';
import { ServiceRequestModule } from './service-request/service-request.module';
import { NotificationModule } from './notification/notification.module';
import { PmocModule } from './pmoc/pmoc.module';
import { PaymentModule } from './payment/payment.module';
import { CashModule } from './cash/cash.module';
import { SubscriptionModule } from './subscription/subscription.module';
import { SupportModule } from './support/support.module';
import { TechnicianModule } from './technician/technician.module';
import { AdminModule } from './admin/admin.module';
import { UploadModule } from './upload/upload.module';
import { ChatModule } from './chat/chat.module';
import { CardModule } from './card/card.module';

@Module({
  imports: [
    ConfigModule.forRoot(),
    AuthModule,
    AddressModule,
    NotificationModule,
    ServiceRequestModule,
    PmocModule,
    PaymentModule,
    CashModule,
    SubscriptionModule,
    SupportModule,
    TechnicianModule,
    AdminModule,
    UploadModule,
    ChatModule,
    CardModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}