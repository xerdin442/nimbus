import {
  HttpStatus,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import { DbService } from '@src/db/db.service';
import { platformAdmins } from '@src/db/schema';
import type { PlatformAdmin } from '@src/db/schema/types';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import { Secrets } from '@src/common/secrets';
import type { PlatformAdminContext, Transaction } from '@src/common/types';
import { PlatformMailService } from '@src/notifications/platform-mail.service';
import { platformInvitationEmail } from '@src/notifications/templates';
import { PLATFORM_INVITE_TTL_MS } from './platform.constants';
import { PlatformLogsService } from './platform-logs.service';
import { SignInCodesService } from './sign-in-codes.service';

@Injectable()
export class PlatformAdminsService implements OnApplicationBootstrap {
  private readonly logger = Logger(PlatformAdminsService.name);

  constructor(
    private readonly db: DbService,
    private readonly codes: SignInCodesService,
    private readonly mail: PlatformMailService,
    private readonly logs: PlatformLogsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.syncSuperAdmin(Secrets.NIMBUS_SUPER_ADMIN_EMAIL);
  }

  /**
   * NIMBUS_SUPER_ADMIN_EMAIL decides who the super admin is: a previous one loses access. A restart
   * also unblocks the super admin, since nobody else can.
   */
  async syncSuperAdmin(email: string): Promise<void> {
    await this.db.client.transaction(async (tx) => {
      const removed = await tx
        .delete(platformAdmins)
        .where(
          and(
            eq(platformAdmins.isSuperAdmin, true),
            ne(platformAdmins.email, email),
          ),
        )
        .returning({ email: platformAdmins.email });
      for (const previous of removed) {
        await this.logs.record(tx, {
          action: 'admin.removed',
          actorEmail: null,
          target: previous.email,
        });
      }

      const superAdmin = {
        isSuperAdmin: true,
        isBlocked: false,
        blockedAt: null,
        inviteExpiresAt: null,
      };
      await tx
        .insert(platformAdmins)
        .values({ email, ...superAdmin })
        .onConflictDoUpdate({ target: platformAdmins.email, set: superAdmin });
    });
    await this.codes.forget(email);
  }

  list(): Promise<PlatformAdmin[]> {
    return this.db.client
      .select()
      .from(platformAdmins)
      .orderBy(
        desc(platformAdmins.isSuperAdmin),
        asc(platformAdmins.createdAt),
      );
  }

  /** Inviting someone who hasn't joined yet sends the email again and gives them another 24 hours. */
  async invite(
    email: string,
    actor: PlatformAdminContext,
  ): Promise<{ admin: PlatformAdmin; emailSent: boolean }> {
    const inviteExpiresAt = new Date(Date.now() + PLATFORM_INVITE_TTL_MS);

    const admin = await this.db.client.transaction(async (tx) => {
      const [invited] = await tx
        .insert(platformAdmins)
        .values({ email, inviteExpiresAt })
        .onConflictDoUpdate({
          target: platformAdmins.email,
          set: { inviteExpiresAt },
          setWhere: and(
            isNull(platformAdmins.joinedAt),
            eq(platformAdmins.isBlocked, false),
            eq(platformAdmins.isSuperAdmin, false),
          ),
        })
        .returning();

      if (!invited) {
        const [existing] = await tx
          .select({ isBlocked: platformAdmins.isBlocked })
          .from(platformAdmins)
          .where(eq(platformAdmins.email, email));
        throw existing?.isBlocked
          ? new CodedException(
              HttpStatus.CONFLICT,
              'platform_admin_blocked',
              'This email is blocked; unblock it first',
            )
          : new CodedException(
              HttpStatus.CONFLICT,
              'platform_admin_exists',
              'This person is already an admin',
            );
      }

      await this.logs.record(tx, {
        action: 'admin.invited',
        actorEmail: actor.email,
        target: email,
      });
      return invited;
    });

    return { admin, emailSent: await this.sendInvitation(email) };
  }

  /** Also cancels an invitation. Their sessions go with them. */
  async remove(id: string, actor: PlatformAdminContext): Promise<void> {
    await this.db.client.transaction(async (tx) => {
      const admin = await this.lock(tx, id);
      if (admin.isSuperAdmin) {
        throw new CodedException(
          HttpStatus.CONFLICT,
          'super_admin_required',
          'The super admin is changed with NIMBUS_SUPER_ADMIN_EMAIL',
        );
      }
      if (admin.isBlocked) {
        // Deleting the row would quietly lift the block.
        throw new CodedException(
          HttpStatus.CONFLICT,
          'platform_admin_blocked',
          'This email is blocked; unblock it first',
        );
      }

      await tx.delete(platformAdmins).where(eq(platformAdmins.id, id));
      await this.logs.record(tx, {
        action: 'admin.removed',
        actorEmail: actor.email,
        target: admin.email,
      });
    });
  }

  /** An admin gets their access back. A stranger is only forgotten: they still need an invitation. */
  async unblock(id: string, actor: PlatformAdminContext): Promise<void> {
    const email = await this.db.client.transaction(async (tx) => {
      const admin = await this.lock(tx, id);
      if (!admin.isBlocked) return null;

      const isStranger =
        !admin.isSuperAdmin && !admin.joinedAt && !admin.inviteExpiresAt;
      await (isStranger
        ? tx.delete(platformAdmins).where(eq(platformAdmins.id, id))
        : tx
            .update(platformAdmins)
            .set({ isBlocked: false, blockedAt: null })
            .where(eq(platformAdmins.id, id)));
      await this.logs.record(tx, {
        action: 'admin.unblocked',
        actorEmail: actor.email,
        target: admin.email,
      });
      return admin.email;
    });
    if (email) await this.codes.forget(email);
  }

  private async lock(tx: Transaction, id: string): Promise<PlatformAdmin> {
    const [admin] = await tx
      .select()
      .from(platformAdmins)
      .where(eq(platformAdmins.id, id))
      .for('update');
    if (!admin) throw new NotFoundException('Admin not found');
    return admin;
  }

  private async sendInvitation(email: string): Promise<boolean> {
    try {
      await this.mail.send(
        email,
        platformInvitationEmail({
          email,
          signInUrl: `${Secrets.DASHBOARD_URL}/platform`,
        }),
      );
      return true;
    } catch (error) {
      this.logger.error(
        `Platform invitation to ${email} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
