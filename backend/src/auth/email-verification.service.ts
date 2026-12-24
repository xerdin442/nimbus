import { HttpStatus, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { users } from '@src/db/schema';
import type { User } from '@src/db/schema/types';
import { CodedException } from '@src/common/errors';
import { Secrets } from '@src/common/secrets';
import { Logger } from '@src/common/logger';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import { emailVerificationEmail } from '@src/notifications/templates';
import { OneTimeTokensService } from './one-time-tokens.service';

@Injectable()
export class EmailVerificationService {
  private readonly logger = Logger(EmailVerificationService.name);

  constructor(
    private readonly db: DbService,
    private readonly tokens: OneTimeTokensService,
    private readonly platformMail: PlatformMailService,
  ) {}

  /** Never throws for a mail failure: signup must succeed, and the link can be resent. */
  async sendLink(user: Pick<User, 'id' | 'name' | 'email'>): Promise<void> {
    const token = await this.tokens.issue('email-verification', user.id);
    if (!token) return;

    this.platformMail
      .send(
        user.email,
        emailVerificationEmail({
          name: user.name,
          verifyUrl: `${Secrets.DASHBOARD_URL}/verify-email?token=${token}`,
        }),
      )
      .catch((error: unknown) =>
        this.logger.error(
          `Verification email to ${user.email} failed: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
  }

  async resend(userId: string): Promise<void> {
    const [user] = await this.db.client
      .select()
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));

    if (user) {
      await this.sendLink(user);
    }
  }

  async verify(token: string): Promise<void> {
    const userId = await this.tokens.consume('email-verification', token);

    if (!userId) {
      throw new CodedException(
        HttpStatus.BAD_REQUEST,
        'invalid_verification_token',
        'This verification link is invalid, expired, or already used',
      );
    }

    await this.db.client
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));
  }
}
