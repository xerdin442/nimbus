import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PlatformOnly } from '@src/common/decorators/auth.decorators';
import { CurrentPlatformAdmin } from '@src/common/decorators/request.decorators';
import { SuperAdminOnly } from '@src/common/decorators/super-admin.decorator';
import type { PlatformAdminContext } from '@src/common/types';
import {
  CinemaSearchDto,
  ExtendPaymentDeadlineDto,
  SetLimitsDto,
} from './dto/platform.dto';
import { PlatformCinemasService } from './platform-cinemas.service';

@PlatformOnly()
@Controller('platform/cinemas')
export class PlatformCinemasController {
  constructor(private readonly cinemas: PlatformCinemasService) {}

  /** Unpaid ones first, then by name. Also used to choose who an enterprise plan is for. */
  @Get()
  list(@Query() query: CinemaSearchDto) {
    return this.cinemas.list(query);
  }

  @Get(':id')
  view(@Param('id', ParseUUIDPipe) id: string) {
    return this.cinemas.view(id);
  }

  @Put(':id/limits')
  @SuperAdminOnly()
  setLimits(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetLimitsDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.cinemas.setLimits(id, dto, admin);
  }

  @Post(':id/extend-grace-period')
  @HttpCode(HttpStatus.OK)
  @SuperAdminOnly()
  extendPaymentDeadline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { until }: ExtendPaymentDeadlineDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.cinemas.extendPaymentDeadline(id, until, admin);
  }
}
