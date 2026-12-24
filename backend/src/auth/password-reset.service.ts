import { HttpStatus, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { users } from '@src/db/schema';
import { PasswordService } from '@src/common/helpers';
import { CodedException } from '@src/common/errors';
import { Secrets } from '@src/common/secrets';
import { Logger } from '@src/common/logger';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import { passwordResetEmail } from '@src/notifications/templates';
import { OneTimeTokensService } from './one-time-tokens.service';
import { SessionsService } from './sessions.service';

@Injectable()
export class PasswordResetService {
  private readonly logger = Logger(PasswordResetService.name);

  constructor(
    private readonly db: DbService,
    private readonly tokens: OneTimeTokensService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionsService,
    private readonly platformMail: PlatformMailService,
  ) {}

  async requestReset(email: string): Promise<void> {
    const [user] = await this.db.client
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.email, email.toLowerCase()));

    if (!user) return;

    const token = await this.tokens.issue('password-reset', user.id);
    if (!token) return;

    this.platformMail
      .send(
        user.email,
        passwordResetEmail({
          name: user.name,
          resetUrl: `${Secrets.DASHBOARD_URL}/reset-password?token=${token}`,
        }),
      )
      .catch((error: unknown) =>
        this.logger.error(
          `Password reset email to ${user.email} failed: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
  }

  async reset(token: string, newPassword: string): Promise<void> {
    const userId = await this.tokens.consume('password-reset', token);

    if (!userId) {
      throw new CodedException(
        HttpStatus.BAD_REQUEST,
        'invalid_reset_token',
        'This reset link is invalid, expired, or already used',
      );
    }

    await this.db.client
      .update(users)
      .set({
        passwordHash: await this.passwords.hash(newPassword),
        // The link was emailed to this address, so using it proves ownership.
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
      })
      .where(eq(users.id, userId));

    await this.sessions.revokeAllForUser(userId);
  }
}
