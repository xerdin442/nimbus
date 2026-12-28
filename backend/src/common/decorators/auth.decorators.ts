import { applyDecorators, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@src/common/guards/jwt-auth.guard';
import { OrgMemberGuard } from '@src/common/guards/org-member.guard';
import { RolesGuard } from '@src/common/guards/roles.guard';
import { ApiKeyGuard } from '@src/common/guards/api-key.guard';
import { ApiKeyRateLimitGuard } from '@src/common/guards/api-key-rate-limit.guard';
import { OrgVerifiedGuard } from '@src/common/guards/org-verified.guard';
import { SubscriptionActiveGuard } from '@src/common/guards/subscription-active.guard';
import { FeatureGuard } from '@src/common/guards/feature.guard';
import { PlatformGuard } from '@src/common/guards/platform.guard';
import { Roles } from './roles.decorator';
import { RequiresSubscription } from './requires-subscription.decorator';
import type { Role } from '@src/db/schema/types';

export const Dashboard = (...roles: Role[]) =>
  applyDecorators(
    UseGuards(
      JwtAuthGuard,
      OrgMemberGuard,
      RolesGuard,
      OrgVerifiedGuard,
      SubscriptionActiveGuard,
      FeatureGuard,
    ),
    Roles(...roles),
  );

/**
 * Public API routes need an active subscription in live mode; test mode is never billing-gated.
 */
export const PublicApi = () =>
  applyDecorators(
    UseGuards(ApiKeyGuard, ApiKeyRateLimitGuard, SubscriptionActiveGuard),
    RequiresSubscription(),
  );

/** Signed-in platform admins only. Cinema sign-ins are rejected. */
export const PlatformOnly = () => applyDecorators(UseGuards(PlatformGuard));
