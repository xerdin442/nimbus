import {
  Body,
  Controller,
  Delete,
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
import { PlatformEmailDto } from './dto/platform.dto';
import { PlatformAdminsService } from './platform-admins.service';
import { PlatformLogsService } from './platform-logs.service';

@PlatformOnly()
@Controller('platform')
export class PlatformAdminsController {
  constructor(
    private readonly admins: PlatformAdminsService,
    private readonly logs: PlatformLogsService,
  ) {}

  @Get('admins')
  list() {
    return this.admins.list();
  }

  @Post('admins')
  @SuperAdminOnly()
  invite(
    @Body() dto: PlatformEmailDto,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.admins.invite(dto.email, admin);
  }

  @Post('admins/:id/unblock')
  @SuperAdminOnly()
  @HttpCode(HttpStatus.NO_CONTENT)
  unblock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.admins.unblock(id, admin);
  }

  @Delete('admins/:id')
  @SuperAdminOnly()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlatformAdmin() admin: PlatformAdminContext,
  ) {
    return this.admins.remove(id, admin);
  }

  @Get('logs')
  listLogs(@Query() query: PaginationDto) {
    return this.logs.list(query);
  }
}
