import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Dashboard } from '@src/common/decorators/auth.decorators';
import {
  CurrentTenant,
  CurrentUser,
} from '@src/common/decorators/request.decorators';
import type { AuthenticatedUser, TenantContext } from '@src/common/types';
import { EmailsService } from '../emails.service';
import {
  ListEmailDeliveriesQueryDto,
  RetryEmailDeliveriesDto,
} from '../dto/email-delivery.dto';

@Dashboard('owner', 'manager')
@Controller('dashboard/emails/deliveries')
export class EmailDeliveriesController {
  constructor(private readonly emails: EmailsService) {}

  @Get()
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListEmailDeliveriesQueryDto,
  ) {
    return this.emails.list(tenant, query);
  }

  @Get(':id/preview')
  preview(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.emails.preview(tenant, id);
  }

  @Post('retry')
  retryMany(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RetryEmailDeliveriesDto,
  ) {
    return this.emails.retry(tenant, user.id, dto);
  }

  @Post(':id/retry')
  retryOne(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.emails.retry(tenant, user.id, { ids: [id] }, { single: true });
  }
}
