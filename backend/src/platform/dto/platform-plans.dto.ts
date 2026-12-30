import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { planTierEnum } from '@src/db/schema';
import type { PlanTier } from '@src/db/schema/types';
import type { Entitlements, PlanStatus } from '@src/common/types';
import { PAYSTACK_PLAN_CODE } from '@src/common/util';

const LIMIT_MAX = 10_000_000;

export class PlanCodeDto {
  @Matches(PAYSTACK_PLAN_CODE, {
    message: 'planCode must be a Paystack plan code, such as PLN_abc123',
  })
  planCode: string;
}

/** Every limit is sent, so nothing falls back to Basic's unnoticed. */
export class PlanEntitlementsDto implements Entitlements {
  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'locations.max': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'screens.max': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'members.max': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'api_keys.live.max': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'webhook_endpoints.live.max': number;

  @IsBoolean()
  'reports.export': boolean;

  @IsBoolean()
  'email.branding': boolean;

  @IsBoolean()
  tmdb_import: boolean;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'api.rate_limit_per_sec': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'reports.history_days': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'activity_logs.retention_days': number;

  @IsInt()
  @Min(1)
  @Max(LIMIT_MAX)
  'tickets.monthly': number;

  @IsInt()
  @Min(0)
  @Max(100)
  'tickets.hard_stop_pct': number;
}

export class CreatePlanDto extends PlanCodeDto {
  @IsIn(planTierEnum.enumValues)
  tier: PlanTier;

  /** Enterprise plans only: the cinema it's for. */
  @ValidateIf(
    ({ tier, organizationId }: CreatePlanDto) =>
      tier === 'enterprise' || organizationId !== undefined,
  )
  @IsUUID()
  organizationId?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => PlanEntitlementsDto)
  entitlements: PlanEntitlementsDto;

  /** Annual plans only. 0.15 is 15%. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1)
  discount?: number | null;
}

export class UpdatePlanDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(PAYSTACK_PLAN_CODE, {
    message: 'planCode must be a Paystack plan code, such as PLN_abc123',
  })
  planCode?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDefined()
  @ValidateNested()
  @Type(() => PlanEntitlementsDto)
  entitlements?: PlanEntitlementsDto;

  /** Null takes the discount off. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1)
  discount?: number | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['on_sale', 'hidden', 'retired'])
  status?: PlanStatus;
}
