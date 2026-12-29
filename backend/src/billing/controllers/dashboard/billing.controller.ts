import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseInterceptors,
} from '@nestjs/common';
import { Dashboard } from '@src/common/decorators/auth.decorators';
import { CurrentMembership } from '@src/common/decorators/request.decorators';
import type { MembershipContext } from '@src/common/types';
import { BillingOverviewService } from '../../billing-overview.service';
import { BillingService } from '../../billing.service';
import { PaystackErrorsInterceptor } from '../../paystack-errors.interceptor';
import { ChangePlanDto, SubscribeDto } from '../../dto/billing.dto';

@Dashboard('owner')
@UseInterceptors(PaystackErrorsInterceptor)
@Controller('dashboard/billing')
export class BillingController {
  constructor(
    private readonly overview: BillingOverviewService,
    private readonly billing: BillingService,
  ) {}

  @Get()
  get(@CurrentMembership() membership: MembershipContext) {
    return this.overview.get(membership.orgId);
  }

  @Post('subscribe')
  subscribe(
    @CurrentMembership() membership: MembershipContext,
    @Body() dto: SubscribeDto,
  ) {
    return this.billing.subscribe(membership.orgId, dto);
  }

  @Post('upgrade')
  upgrade(
    @CurrentMembership() membership: MembershipContext,
    @Body() dto: ChangePlanDto,
  ) {
    return this.billing.upgrade(membership.orgId, dto);
  }

  @Post('downgrade')
  downgrade(
    @CurrentMembership() membership: MembershipContext,
    @Body() dto: ChangePlanDto,
  ) {
    return this.billing.downgrade(membership.orgId, dto);
  }

  /** From a discontinued plan to the one that replaced it, at renewal. */
  @Post('switch')
  @HttpCode(HttpStatus.OK)
  switchPlan(@CurrentMembership() membership: MembershipContext) {
    return this.billing.switchPlan(membership.orgId);
  }

  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentMembership() membership: MembershipContext) {
    return this.billing.cancel(membership.orgId);
  }

  @Post('pay-now')
  @HttpCode(HttpStatus.OK)
  payNow(@CurrentMembership() membership: MembershipContext) {
    return this.billing.payNow(membership.orgId);
  }

  @Get('manage-link')
  manageLink(@CurrentMembership() membership: MembershipContext) {
    return this.billing.manageLink(membership.orgId);
  }

  @Post('manage-email')
  @HttpCode(HttpStatus.OK)
  manageEmail(@CurrentMembership() membership: MembershipContext) {
    return this.billing.sendManageEmail(membership.orgId);
  }
}
