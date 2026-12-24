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
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '@src/common/guards/jwt-auth.guard';
import { CurrentUser } from '@src/common/decorators/request.decorators';
import {
  AUTH_RATE_LIMITS,
  AuthThrottle,
} from '@src/common/decorators/auth-throttle.decorator';
import type {
  AuthenticatedUser,
  AuthTokens,
  ClientInfo,
} from '@src/common/types';
import { AuthService } from './auth.service';
import { SessionsService } from './sessions.service';
import { PasswordResetService } from './password-reset.service';
import { EmailVerificationService } from './email-verification.service';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';
import {
  AcceptInvitationDto,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './dto/auth.dto';

const clientInfo = (req: Request): ClientInfo => ({
  userAgent: req.headers['user-agent'],
  ipAddress: req.ip,
});

const withRefreshCookie = <T extends { tokens: AuthTokens }>(
  res: Response,
  result: T,
) => ({ ...result, tokens: setRefreshCookie(res, result.tokens) });

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly passwordReset: PasswordResetService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  @Post('signup')
  @AuthThrottle(AUTH_RATE_LIMITS.signup)
  async signup(
    @Body() dto: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return withRefreshCookie(res, await this.auth.signup(dto, clientInfo(req)));
  }

  @Post('login')
  @AuthThrottle(AUTH_RATE_LIMITS.login)
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return withRefreshCookie(res, await this.auth.login(dto, clientInfo(req)));
  }

  /** Rotates the refresh cookie and returns a new access token. */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = readRefreshCookie(req);
    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    return setRefreshCookie(
      res,
      await this.sessions.refresh(refreshToken, clientInfo(req)),
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = readRefreshCookie(req);
    if (refreshToken) {
      await this.sessions.logout(refreshToken);
    }
    clearRefreshCookie(res);
  }

  @Post('invitations/accept')
  @AuthThrottle(AUTH_RATE_LIMITS.acceptInvitation)
  @HttpCode(HttpStatus.OK)
  async acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return withRefreshCookie(
      res,
      await this.auth.acceptInvitation(dto, clientInfo(req)),
    );
  }

  /** Always 202, whether or not the email has an account (no email enumeration). */
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @AuthThrottle(AUTH_RATE_LIMITS.forgotPassword)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.passwordReset.requestReset(dto.email);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle(AUTH_RATE_LIMITS.resetPassword)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.passwordReset.reset(dto.token, dto.password);
  }

  @Post('email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AuthThrottle(AUTH_RATE_LIMITS.verifyEmail)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.emailVerification.verify(dto.token);
  }

  /** Always 202: a no-op when already verified or within the one-minute cooldown. */
  @Post('email/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(JwtAuthGuard)
  @AuthThrottle(AUTH_RATE_LIMITS.resendVerification)
  async resendVerification(@CurrentUser() user: AuthenticatedUser) {
    await this.emailVerification.resend(user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user.id);
  }

  /** Active sessions (devices) for the logged-in user; `current` marks this one. */
  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.sessions.list(user.id, user.sessionId);
  }

  /** Remote sign-out of one of the user's own sessions (including this one). */
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sessions.revokeForUser(user.id, id);
  }
}
