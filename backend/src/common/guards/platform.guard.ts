import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SUPER_ADMIN_KEY } from '@src/common/decorators/super-admin.decorator';
import { CodedException } from '@src/common/errors';
import { Secrets } from '@src/common/secrets';
import type { PlatformRequest } from '@src/common/types';
import { PlatformAuthService } from '@src/platform/platform-auth.service';
import { readPlatformCookie } from '@src/platform/platform-cookie';

@Injectable()
export class PlatformGuard implements CanActivate {
  constructor(
    private readonly auth: PlatformAuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PlatformRequest>();

    // The cookie alone signs a request, and sites on sibling subdomains count as the same site.
    const { origin } = request.headers;
    if (origin && origin !== Secrets.DASHBOARD_URL) {
      throw new CodedException(
        HttpStatus.FORBIDDEN,
        'origin_not_allowed',
        'Platform requests must come from the dashboard',
      );
    }

    const token = readPlatformCookie(request);
    const admin = token ? await this.auth.authenticate(token) : null;
    if (!admin) throw new UnauthorizedException('Sign in to the platform');

    const superAdminOnly = this.reflector.getAllAndOverride<
      boolean | undefined
    >(SUPER_ADMIN_KEY, [context.getHandler(), context.getClass()]);
    if (superAdminOnly && !admin.isSuperAdmin) {
      throw new CodedException(
        HttpStatus.FORBIDDEN,
        'super_admin_only',
        'Only the super admin can perform this action',
      );
    }

    request.platformAdmin = admin;
    return true;
  }
}
