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
import { TechnicianModule } from './technician/technician.module'; // <--- Adicionei aqui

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
    TechnicianModule, // <--- E adicionei aqui na lista
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}