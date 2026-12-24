import { Controller, Get, Query } from '@nestjs/common';
import { Dashboard } from '@src/common/decorators/auth.decorators';
import {
  CurrentMembership,
  CurrentTenant,
} from '@src/common/decorators/request.decorators';
import type { MembershipContext, TenantContext } from '@src/common/types';
import { ActivityService } from './activity.service';
import { ListActivityQueryDto } from './dto/activity.dto';

@Dashboard('owner', 'manager')
@Controller('dashboard/activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  list(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Query() query: ListActivityQueryDto,
  ) {
    return this.activity.list(tenant, membership, query);
  }
}
