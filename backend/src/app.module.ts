import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { EventEmitterModule } from '@nestjs/event-emitter';
import type { RedisClientType } from 'redis';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import { DashboardModeMiddleware } from './common/middleware/dashboard-mode.middleware';
import { applyThrottlerConfig } from './common/util';
import { REDIS_CLIENT, RedisModule } from './common/cache';
import { HelpersModule } from './common/helpers';
import { UploadsModule } from './common/uploads/uploads.module';
import { DbModule } from './db/db.module';
import { EntitlementsModule } from './entitlements/entitlements.module';
import { ActivityModule } from './activity/activity.module';
import { BillingModule } from './billing/billing.module';
import { AuthModule } from './auth/auth.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentsModule } from './payments/payments.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { LocationsModule } from './locations/locations.module';
import { ScreensModule } from './screens/screens.module';
import { MoviesModule } from './movies/movies.module';
import { ShowtimesModule } from './showtimes/showtimes.module';
import { TicketsModule } from './tickets/tickets.module';
import { ConcessionsModule } from './concessions/concessions.module';
import { ReservationsModule } from './reservations/reservations.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { ReportsModule } from './reports/reports.module';
import { PlatformModule } from './platform/platform.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot(applyThrottlerConfig()),
    EventEmitterModule.forRoot(),
    BullModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS_CLIENT],
      useFactory: (redis: RedisClientType) => ({ connection: redis }),
    }),
    DbModule,
    RedisModule,
    HelpersModule,
    UploadsModule,
    EntitlementsModule,
    ActivityModule,
    BillingModule,
    AuthModule,
    OrganizationsModule,
    NotificationsModule,
    PaymentsModule,
    ApiKeysModule,
    LocationsModule,
    ScreensModule,
    MoviesModule,
    ShowtimesModule,
    TicketsModule,
    ConcessionsModule,
    ReservationsModule,
    WebhooksModule,
    ReportsModule,
    PlatformModule,
  ],

  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*path}');
    consumer.apply(DashboardModeMiddleware).forRoutes('dashboard/{*path}');
  }
}
