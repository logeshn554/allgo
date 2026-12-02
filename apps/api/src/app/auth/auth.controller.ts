import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@org/types';
import { CurrentUser, Public } from '../../common';
import { AppAuthPolicyService } from './app-auth-policy.service';
import {
  LoginDto,
  LookupIdentifierDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly policyService: AppAuthPolicyService,
  ) {}

  @Public()
  @Get('policy')
  @ApiOperation({ summary: 'Get effective per-app authentication policy' })
  getPolicy(@Query('appId') queryAppId?: string, @Headers('x-allgo-app') headerAppId?: string) {
    return this.policyService.getEffectivePolicy(queryAppId ?? headerAppId);
  }

  @Public()
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve identifier type and available auth methods' })
  lookup(@Body() dto: LookupIdentifierDto, @Headers('x-allgo-app') appId?: string) {
    return this.authService.lookupIdentifier(dto, appId);
  }

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new user account' })
  register(
    @Body() dto: RegisterDto,
    @Headers('x-allgo-app') appId?: string,
    @Headers('x-allgo-device-id') deviceId?: string,
  ) {
    return this.authService.register(dto, appId, deviceId);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email and password' })
  login(
    @Body() dto: LoginDto,
    @Headers('x-allgo-app') appId?: string,
    @Headers('x-allgo-device-id') deviceId?: string,
  ) {
    return this.authService.login(dto, appId, deviceId);
  }

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 6-digit OTP to phone or email' })
  sendOtp(@Body() dto: SendOtpDto, @Headers('x-allgo-app') appId?: string) {
    return this.authService.sendOtp(dto, appId);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and issue JWT session tokens' })
  verifyOtp(@Body() dto: VerifyOtpDto, @Headers('x-allgo-app') appId?: string) {
    return this.authService.verifyOtp(dto, appId);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue a new token pair' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active refresh session' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile' })
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }
}
