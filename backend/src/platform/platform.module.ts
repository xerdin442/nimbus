import { Module } from '@nestjs/common';
import { NotificationsModule } from '@src/notifications/notifications.module';
import { PlatformAdminsController } from './platform-admins.controller';
import { PlatformAdminsService } from './platform-admins.service';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';
import { PlatformLogsService } from './platform-logs.service';
import { PlatformPlansController } from './platform-plans.controller';
import { PlatformPlansService } from './platform-plans.service';
import { SignInCodesService } from './sign-in-codes.service';

/** For the people who run Nimbus itself, apart from every cinema. */
@Module({
  imports: [NotificationsModule],
  controllers: [
    PlatformAuthController,
    PlatformAdminsController,
    PlatformPlansController,
  ],
  providers: [
    PlatformAuthService,
    PlatformAdminsService,
    PlatformLogsService,
    PlatformPlansService,
    SignInCodesService,
  ],
})
export class PlatformModule {}
