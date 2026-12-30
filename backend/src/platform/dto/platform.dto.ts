import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsDefined,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import { CODE_LENGTH } from '../platform.constants';
import { PlanEntitlementsDto } from './platform-plans.dto';

const EMAIL_MAX = 254;
const SEARCH_MAX = 100;
const REASON_MIN = 3;
const REASON_MAX = 200;

export class PlatformEmailDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(EMAIL_MAX)
  email: string;
}

export class PlatformSignInDto extends PlatformEmailDto {
  @Matches(new RegExp(`^\\d{${CODE_LENGTH}}$`), {
    message: `code must be ${CODE_LENGTH} digits`,
  })
  code: string;
}

export class CinemaSearchDto extends PaginationDto {
  /** Part of its name or slug. */
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_MAX)
  search?: string;
}

class CustomLimitsDto extends PartialType(PlanEntitlementsDto, {
  skipNullProperties: false,
}) {}

export class SetLimitsDto {
  /** Every custom limit the cinema should have. The rest come from its plan. */
  @IsDefined()
  @ValidateNested()
  @Type(() => CustomLimitsDto)
  limits: CustomLimitsDto;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(REASON_MIN)
  @MaxLength(REASON_MAX)
  reason: string;
}

export class ExtendPaymentDeadlineDto {
  @Type(() => Date)
  @IsDate()
  until: Date;
}

export class MatchPaymentDto {
  /** The cinema it belongs to. */
  @IsUUID()
  organizationId: string;
}
