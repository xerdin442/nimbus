import { ApiProperty, ApiSchema, PartialType, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import { CONCESSION_CATEGORIES } from '@src/db/schema/types';
import type { ConcessionCategory } from '@src/db/schema/types';
import { SAMPLE_IDS } from '@src/docs/models';

export const MAX_CONCESSION_LINES = 20;
export const MAX_CONCESSION_QUANTITY = 20;
const MAX_STOCK_COUNT = 1_000_000;

export class ListConcessionItemsQueryDto {
  @IsUUID()
  locationId: string;
}

export class CreateConcessionItemDto {
  @IsUUID()
  locationId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @IsIn(CONCESSION_CATEGORIES)
  category: ConcessionCategory;

  /** Minor units. */
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  price: number;

  /** Left out or null when the cinema doesn't count it. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_STOCK_COUNT)
  stockCount?: number | null;
}

/** The stock count has its own endpoint, which staff can use too. */
export class UpdateConcessionItemDto extends PartialType(
  OmitType(CreateConcessionItemDto, ['locationId', 'stockCount']),
) {}

export class UpdateStockDto {
  /** Null stops counting. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_STOCK_COUNT)
  stockCount?: number | null;

  /** The count being replaced, so that a sale made in the meantime isn't undone. */
  @ValidateIf(
    (dto: UpdateStockDto) =>
      dto.stockCount !== undefined && dto.previousStockCount !== null,
  )
  @IsInt()
  previousStockCount?: number | null;

  @IsOptional()
  @IsBoolean()
  isSoldOut?: boolean;
}

@ApiSchema({ name: 'ConcessionLine' })
export class ConcessionLineDto {
  @ApiProperty({ format: 'uuid', example: SAMPLE_IDS.concessionItem })
  @IsUUID()
  itemId: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: MAX_CONCESSION_QUANTITY,
    example: 2,
  })
  @IsInt()
  @Min(1)
  @Max(MAX_CONCESSION_QUANTITY)
  quantity: number;
}

const itemIdOf = (line?: ConcessionLineDto) => line?.itemId;

export class CounterSaleDto {
  @IsUUID()
  locationId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_CONCESSION_LINES)
  @ArrayUnique(itemIdOf)
  @ValidateNested({ each: true })
  @Type(() => ConcessionLineDto)
  items: ConcessionLineDto[];

  @IsIn(['cash', 'pos'])
  method: 'cash' | 'pos';
}

export class ListCounterSalesQueryDto extends PaginationDto {
  @IsUUID()
  locationId: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(20)
  code?: string;
}

export class RefundCounterSaleDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
