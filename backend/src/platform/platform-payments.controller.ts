import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PlatformOnly } from '@src/common/decorators/auth.decorators';
import { CurrentPlatformAdmin } from '@src/common/decorators/request.decorators';
import { SuperAdminOnly } from '@src/common/decorators/super-admin.decorator';
import { PaginationDto } from '@src/common/dto/pagination.dto';
import type { PlatformAdminContext } from '@src/common/types';
import { MatchPaymentDto } from './dto/platform.dto';
import { PlatformPaymentsService } from './platform-payments.service';

/** Messages about subscriptions that need a person. Everything else is handled by itself. */
@PlatformOnly()
@Controller('platform/payments')
export class PlatformPaymentsController {
  constructor(private readonly payments: PlatformPaymentsService) {}

  @Get()
  list(@Query() query: PaginationDto) {
    return this.payments.list(query);
  }

  /** Also matches everything else that's waiting from the same customer. */
  @Post(':id/match')
  @HttpCode(HttpStatus.OK)
  @SuperAdminOnly()
  match(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { organizationId }: MatchPaymentDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.payments.match(id, organizationId, admin);
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SuperAdminOnly()
  retry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.payments.retry(id, admin);
  }

  /** For messages that aren't about Nimbus, or were dealt with by hand. */
  @Post(':id/ignore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SuperAdminOnly()
  ignore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.payments.ignore(id, admin);
  }
}
