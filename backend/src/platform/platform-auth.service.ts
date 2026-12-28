import { HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { platformAdmins, platformSessions } from '@src/db/schema';
import type { PlatformAdmin } from '@src/db/schema/types';
import { EncryptionService } from '@src/common/helpers';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import { USER_AGENT_MAX } from '@src/common/util';
import type { ClientInfo, PlatformAdminContext } from '@src/common/types';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import { platformSignInCodeEmail } from '@src/notifications/templates';
import { PLATFORM_SESSION_TTL_MS } from './platform.constants';
import { PlatformLogsService } from './platform-logs.service';
import { SignInCodesService } from './sign-in-codes.service';

const canSignIn = (admin: PlatformAdmin | undefined): admin is PlatformAdmin =>
  admin !== undefined &&
  !admin.isBlocked &&
  (admin.isSuperAdmin ||
    admin.joinedAt !== null ||
    (admin.inviteExpiresAt !== null && admin.inviteExpiresAt > new Date()));

const blockedError = () =>
  new CodedException(
    HttpStatus.FORBIDDEN,
    'platform_email_blocked',
    'This email is blocked after too many wrong codes',
  );

const expiredCodeError = () =>
  new CodedException(
    HttpStatus.BAD_REQUEST,
    'platform_code_expired',
    'This code has expired or was already used',
  );

@Injectable()
export class PlatformAuthService {
  private readonly logger = Logger(PlatformAuthService.name);

  constructor(
    private readonly db: DbService,
    private readonly codes: SignInCodesService,
    private readonly encryption: EncryptionService,
    private readonly mail: PlatformMailService,
    private readonly logs: PlatformLogsService,
  ) {}

  /**
   * Strangers get a code too, but it's never sent. Every answer here and in `signIn` is then the
   * same for them as for an admin, so it can't be used to find out who the admins are.
   */
  async requestCode(email: string): Promise<void> {
    const admin = await this.findByEmail(email);
    if (admin?.isBlocked) throw blockedError();

    const code = await this.codes.issue(email);
    if (!code || !canSignIn(admin)) return;

    // Not awaited: a slower answer would give admins away.
    this.mail
      .send(email, platformSignInCodeEmail({ code }))
      .catch((error: unknown) =>
        this.logger.error(
          `Platform sign-in code to ${email} failed: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
  }

  /** The new session's token, for the cookie. */
  async signIn(
    email: string,
    code: string,
    client: ClientInfo,
  ): Promise<string> {
    if ((await this.findByEmail(email))?.isBlocked) throw blockedError();

    const check = await this.codes.check(email, code);
    switch (check.result) {
      case 'expired':
        throw expiredCodeError();
      case 'wrong':
        throw new CodedException(
          HttpStatus.BAD_REQUEST,
          'platform_code_wrong',
          'This code is not correct',
          { triesLeft: check.triesLeft },
        );
      case 'out_of_tries':
        await this.block(email);
        throw blockedError();
      case 'right':
        return this.startSession(email, client);
    }
  }

  async signOut(token: string): Promise<void> {
    await this.db.client
      .delete(platformSessions)
      .where(eq(platformSessions.tokenHash, this.encryption.hash(token)));
  }

  /**
   * A block doesn't end sessions that are already open. Otherwise anyone who knows an admin's email
   * could throw them out by guessing codes.
   */
  async authenticate(token: string): Promise<PlatformAdminContext | null> {
    const [admin] = await this.db.client
      .select({
        id: platformAdmins.id,
        email: platformAdmins.email,
        isSuperAdmin: platformAdmins.isSuperAdmin,
        sessionExpiresAt: platformSessions.expiresAt,
      })
      .from(platformSessions)
      .innerJoin(
        platformAdmins,
        eq(platformAdmins.id, platformSessions.adminId),
      )
      .where(
        and(
          eq(platformSessions.tokenHash, this.encryption.hash(token)),
          gt(platformSessions.expiresAt, new Date()),
        ),
      );
    return admin ?? null;
  }

  private async startSession(
    email: string,
    client: ClientInfo,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');

    await this.db.client.transaction(async (tx) => {
      const [admin] = await tx
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
        .for('update');
      if (!canSignIn(admin)) throw expiredCodeError();

      const now = new Date();
      await tx
        .update(platformAdmins)
        .set({
          joinedAt: sql`coalesce(${platformAdmins.joinedAt}, now())`,
          inviteExpiresAt: null,
          lastSignInAt: now,
        })
        .where(eq(platformAdmins.id, admin.id));
      if (!admin.joinedAt) {
        await this.logs.record(tx, {
          action: 'admin.joined',
          actorEmail: email,
          target: email,
        });
      }

      await tx
        .delete(platformSessions)
        .where(lte(platformSessions.expiresAt, now));
      await tx.insert(platformSessions).values({
        adminId: admin.id,
        tokenHash: this.encryption.hash(token),
        userAgent: client.userAgent?.slice(0, USER_AGENT_MAX),
        ipAddress: client.ipAddress,
        expiresAt: new Date(now.getTime() + PLATFORM_SESSION_TTL_MS),
      });
    });

    return token;
  }

  /** Strangers are added to the table just to be blocked. */
  private async block(email: string): Promise<void> {
    const blocked = { isBlocked: true, blockedAt: new Date() };
    await this.db.client.transaction(async (tx) => {
      const rows = await tx
        .insert(platformAdmins)
        .values({ email, ...blocked })
        .onConflictDoUpdate({
          target: platformAdmins.email,
          set: blocked,
          setWhere: eq(platformAdmins.isBlocked, false),
        })
        .returning({ id: platformAdmins.id });
      if (rows.length) {
        await this.logs.record(tx, {
          action: 'admin.blocked',
          actorEmail: null,
          target: email,
        });
      }
    });
  }

  private async findByEmail(email: string): Promise<PlatformAdmin | undefined> {
    const [admin] = await this.db.client
      .select()
      .from(platformAdmins)
      .where(eq(platformAdmins.email, email));
    return admin;
  }
}
