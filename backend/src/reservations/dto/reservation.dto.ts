import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  ConcessionLineDto,
  MAX_CONCESSION_LINES,
} from '@src/concessions/dto/concession.dto';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import { CUSTOMER, SAMPLE_IDS } from '@src/docs/models';
import { RESERVATION_STATUSES } from '@src/db/schema/types';
import type { ReservationStatus } from '@src/db/schema/types';

export const MAX_SEATS_PER_RESERVATION = 10;

const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trimUpper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

@ApiSchema({ name: 'Customer' })
export class CustomerDto {
  @ApiProperty({ maxLength: 100, example: CUSTOMER.name })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({
    format: 'email',
    maxLength: 254,
    example: CUSTOMER.email,
    description: 'The tickets are emailed here.',
  })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({ maxLength: 30, example: CUSTOMER.phone })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

/** Physical buyers may not leave any details. */
export class BoxOfficeCustomerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

class SeatSelectionDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_IDS.showtime })
  @IsUUID()
  showtimeId: string;

  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    maxItems: MAX_SEATS_PER_RESERVATION,
    uniqueItems: true,
    example: [SAMPLE_IDS.seat],
    description: `Seat ids from the seat map, up to ${MAX_SEATS_PER_RESERVATION}.`,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SEATS_PER_RESERVATION)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  seatIds: string[];

  @ApiPropertyOptional({
    type: [ConcessionLineDto],
    maxItems: MAX_CONCESSION_LINES,
    description:
      'Snacks to add, from the location’s menu. They’re paid for with the seats.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CONCESSION_LINES)
  @ArrayUnique((line?: ConcessionLineDto) => line?.itemId)
  @ValidateNested({ each: true })
  @Type(() => ConcessionLineDto)
  concessions?: ConcessionLineDto[];
}

@ApiSchema({ name: 'NewReservation' })
export class CreateReservationDto extends SeatSelectionDto {
  @ApiProperty({ type: CustomerDto })
  @ValidateNested()
  @Type(() => CustomerDto)
  customer: CustomerDto;

  @ApiPropertyOptional({
    maxLength: 100,
    example: 'user_1042',
    description:
      'Your own id for the customer. Nimbus sends it back untouched.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  externalCustomerId?: string;
}

export class BoxOfficeSaleDto extends SeatSelectionDto {
  @IsIn(['cash', 'pos'])
  method: 'cash' | 'pos';

  @IsOptional()
  @ValidateNested()
  @Type(() => BoxOfficeCustomerDto)
  customer?: BoxOfficeCustomerDto;
}

@ApiSchema({ name: 'NewCheckout' })
export class CheckoutDto {
  @ApiProperty({
    format: 'uri',
    maxLength: 2000,
    example: `https://example.com/bookings/${SAMPLE_IDS.reservation}`,
    description:
      'The page on your site that Paystack sends the customer back to after a successful payment',
  })
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false,
  })
  @MaxLength(2000)
  callbackUrl: string;
}

export class RefundReservationDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListReservationsQueryDto extends PaginationDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MaxLength(20)
  code?: string;

  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsUUID()
  showtimeId?: string;

  @IsOptional()
  @IsIn(RESERVATION_STATUSES)
  status?: ReservationStatus;
}
