import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AUTH_RATE_LIMITS,
  AuthThrottle,
} from '@src/common/decorators/auth-throttle.decorator';
import { PlatformOnly } from '@src/common/decorators/auth.decorators';
import { CurrentPlatformAdmin } from '@src/common/decorators/request.decorators';
import type { PlatformAdminContext } from '@src/common/types';
import { PlatformEmailDto, PlatformSignInDto } from './dto/platform.dto';
import { PlatformAuthService } from './platform-auth.service';
import {
  clearPlatformCookie,
  readPlatformCookie,
  setPlatformCookie,
} from './platform-cookie';

@Controller('platform/auth')
export class PlatformAuthController {
  constructor(private readonly auth: PlatformAuthService) {}

  /** 202 whether or not the email belongs to an admin. */
  @Post('code')
  @HttpCode(HttpStatus.ACCEPTED)
  @AuthThrottle(AUTH_RATE_LIMITS.platformCode)
  async requestCode(@Body() dto: PlatformEmailDto) {
    await this.auth.requestCode(dto.email);
  }

  @Post('sign-in')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle(AUTH_RATE_LIMITS.platformSignIn)
  async signIn(
    @Body() dto: PlatformSignInDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = await this.auth.signIn(dto.email, dto.code, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setPlatformCookie(res, token);
  }

  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = readPlatformCookie(req);
    if (token) await this.auth.signOut(token);
    clearPlatformCookie(res);
  }

  @Get('me')
  @PlatformOnly()
  me(@CurrentPlatformAdmin() admin: PlatformAdminContext) {
    return admin;
  }
}
