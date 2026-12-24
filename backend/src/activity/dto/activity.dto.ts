import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import { ACTIVITY_ACTIONS, type ActivityAction } from '@src/db/schema/types';

export class ListActivityQueryDto extends PaginationDto {
  @IsOptional()
  @IsIn(ACTIVITY_ACTIONS)
  action?: ActivityAction;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;
}
