import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CODE_LENGTH } from '../platform.constants';

const EMAIL_MAX = 254;
const SEARCH_MAX = 100;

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

export class CinemaSearchDto {
  /** Part of its name or slug. */
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_MAX)
  search?: string;
}
