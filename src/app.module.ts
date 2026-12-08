import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { MembershipsModule } from './memberships/memberships.module.js';
import { PasswordResetsModule } from './password-resets/password-resets.module.js';
import { ModalitiesModule } from './modalities/modalities.module.js';
import { BillingModule } from './billing/billing.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { TenantProfileModule } from './tenant-profile/tenant-profile.module.js';
import { validateEnv } from './config/env.js';
import { PrismaModule } from './prisma/prisma.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthModule,
    InvitationsModule,
    MembershipsModule,
    PasswordResetsModule,
    PlatformModule,
    TenantProfileModule,
    ModalitiesModule,
    BillingModule,
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'gym-management-api',
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
