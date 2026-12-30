import { Module } from '@nestjs/common';
import { NotificationsModule } from '@src/notifications/notifications.module';
import { PlatformAdminsController } from './platform-admins.controller';
import { PlatformAdminsService } from './platform-admins.service';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';
import { PlatformCinemasController } from './platform-cinemas.controller';
import { PlatformCinemasService } from './platform-cinemas.service';
import { PlatformLogsService } from './platform-logs.service';
import { PlatformPaymentsController } from './platform-payments.controller';
import { PlatformPaymentsService } from './platform-payments.service';
import { PlatformPlansController } from './platform-plans.controller';
import { PlatformPlansService } from './platform-plans.service';
import { SignInCodesService } from './sign-in-codes.service';

/** For the people who run Nimbus itself, apart from every cinema. */
@Module({
  imports: [NotificationsModule],
  controllers: [
    PlatformAuthController,
    PlatformAdminsController,
    PlatformCinemasController,
    PlatformPaymentsController,
    PlatformPlansController,
  ],
  providers: [
    PlatformAuthService,
    PlatformAdminsService,
    PlatformCinemasService,
    PlatformLogsService,
    PlatformPaymentsService,
    PlatformPlansService,
    SignInCodesService,
  ],
})
export class PlatformModule {}
