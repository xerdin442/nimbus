import { Module } from '@nestjs/common';
import { NotificationsModule } from '@src/notifications/notifications.module';
import { PlatformAdminsController } from './platform-admins.controller';
import { PlatformAdminsService } from './platform-admins.service';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';
import { PlatformLogsService } from './platform-logs.service';
import { SignInCodesService } from './sign-in-codes.service';

/** For the people who run Nimbus itself, apart from every cinema. */
@Module({
  imports: [NotificationsModule],
  controllers: [PlatformAuthController, PlatformAdminsController],
  providers: [
    PlatformAuthService,
    PlatformAdminsService,
    PlatformLogsService,
    SignInCodesService,
  ],
})
export class PlatformModule {}
