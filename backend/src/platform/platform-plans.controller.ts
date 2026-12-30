import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { PlatformOnly } from '@src/common/decorators/auth.decorators';
import { CurrentPlatformAdmin } from '@src/common/decorators/request.decorators';
import { SuperAdminOnly } from '@src/common/decorators/super-admin.decorator';
import type { PlatformAdminContext } from '@src/common/types';
import {
  CreatePlanDto,
  PlanCodeDto,
  UpdatePlanDto,
} from './dto/platform-plans.dto';
import { PlatformPlansService } from './platform-plans.service';

@PlatformOnly()
@Controller('platform/plans')
export class PlatformPlansController {
  constructor(private readonly plans: PlatformPlansService) {}

  @Get()
  list() {
    return this.plans.list();
  }

  /** What Paystack has for a code, before adding it. */
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  lookup(@Body() dto: PlanCodeDto) {
    return this.plans.lookup(dto.planCode);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh() {
    return this.plans.refresh();
  }

  @Post()
  @SuperAdminOnly()
  create(
    @Body() dto: CreatePlanDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.plans.create(dto, admin);
  }

  @Patch(':id')
  @SuperAdminOnly()
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.plans.update(id, dto, admin);
  }
}
