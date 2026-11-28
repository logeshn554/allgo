import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { AuthManagerRepository } from './data/auth-manager.repository.js';
import { EmailAuthService } from './email-auth.service.js';
import { TokenSessionService } from './token-session.service.js';
import { TwoFactorService } from './two-factor.service.js';

@ApiTags('admin-auth')
@Controller('v1/admin/auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
@ApiHeader({ name: 'X-AllGo-Role', description: 'Active role context (ADMIN)', required: true })
export class AdminAuthController {
  constructor(
    private readonly authManagerRepo: AuthManagerRepository,
    private readonly emailAuthService: EmailAuthService,
    private readonly twoFactorService: TwoFactorService,
    private readonly tokenSessionService: TokenSessionService,
  ) {}

  @Get('settings')
  @ApiOperation({ summary: 'Get global authentication & session settings (Admin)' })
  async getSettings() {
    return this.authManagerRepo.getSettings();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update global authentication & session settings (Admin)' })
  async updateSettings(@Body() body: any, @Req() req: any) {
    return this.authManagerRepo.updateSettings(body, req.user?.userId);
  }

  @Get('apps')
  @ApiOperation({ summary: 'List per-app authentication settings (Admin)' })
  async listAppSettings() {
    return { apps: await this.authManagerRepo.listAppSettings() };
  }

  @Patch('apps/:appId')
  @ApiOperation({ summary: 'Update per-app authentication settings (Admin)' })
  async updateAppSettings(@Param('appId') appId: string, @Body() body: any, @Req() req: any) {
    return this.authManagerRepo.upsertAppSettings(appId, body, req.user?.userId);
  }

  @Get('providers')
  @ApiOperation({ summary: 'List all configured OAuth/OIDC providers (Admin)' })
  async listProviders() {
    return { providers: await this.authManagerRepo.listProviders(false) };
  }

  @Post('providers')
  @ApiOperation({ summary: 'Create or register a custom OAuth/OIDC provider (Admin)' })
  async createProvider(@Body() body: any) {
    if (!body?.slug || !body?.displayName) {
      throw new BadRequestException('slug and displayName are required.');
    }
    return this.authManagerRepo.upsertProvider(body);
  }

  @Patch('providers/:slug')
  @ApiOperation({ summary: 'Update OAuth/OIDC provider configuration & credentials (Admin)' })
  async updateProvider(@Param('slug') slug: string, @Body() body: any) {
    return this.authManagerRepo.upsertProvider({ ...body, slug });
  }

  @Delete('providers/:slug')
  @ApiOperation({ summary: 'Delete a custom OAuth/OIDC provider (Admin)' })
  async deleteProvider(@Param('slug') slug: string) {
    return this.authManagerRepo.deleteProvider(slug);
  }

  @Get('users/:userId/identities')
  @ApiOperation({ summary: 'List all linked login identities for a user (Admin)' })
  async listUserIdentities(@Param('userId') userId: string) {
    return { identities: await this.authManagerRepo.listIdentitiesForUser(userId) };
  }

  @Post('users/:userId/identities')
  @ApiOperation({ summary: 'Link a phone, email, or OAuth identity to a user (Admin)' })
  async linkUserIdentity(@Param('userId') userId: string, @Body() body: any) {
    if (!body?.provider || !body?.providerAccountId) {
      throw new BadRequestException('provider and providerAccountId are required.');
    }
    return this.authManagerRepo.linkIdentity({
      userId,
      provider: body.provider.toLowerCase().trim(),
      providerAccountId: body.providerAccountId.trim(),
      email: body.email || (body.provider === 'email' ? body.providerAccountId : null),
      phone: body.phone || (body.provider === 'phone' ? body.providerAccountId : null),
      displayName: body.displayName || null,
      verified: body.verified ?? true,
    });
  }

  @Delete('users/:userId/identities/:identityId')
  @ApiOperation({ summary: 'Unlink an identity from a user (Admin)' })
  async unlinkUserIdentity(
    @Param('userId') userId: string,
    @Param('identityId') identityId: string,
  ) {
    return this.authManagerRepo.unlinkIdentity(userId, identityId);
  }

  @Get('users/:userId/devices')
  @ApiOperation({ summary: 'List all active devices/sessions for a user (Admin)' })
  async listUserDevices(@Param('userId') userId: string) {
    return { devices: await this.authManagerRepo.listDevicesForUser(userId) };
  }

  @Delete('users/:userId/devices/:deviceId')
  @ApiOperation({ summary: 'Revoke a specific device session for a user (Admin)' })
  async revokeUserDevice(@Param('userId') userId: string, @Param('deviceId') deviceId: string) {
    const res = await this.authManagerRepo.revokeDeviceForUser(userId, deviceId);
    await this.tokenSessionService.invalidateDeviceSession(userId, deviceId, res.sessionTokenHash);
    return { success: true };
  }

  @Delete('users/:userId/devices')
  @ApiOperation({ summary: 'Revoke all active device sessions for a user (Admin)' })
  async revokeAllUserDevices(@Param('userId') userId: string) {
    const res = await this.authManagerRepo.revokeAllDevicesForUser(userId);
    await this.tokenSessionService.invalidateAllUserSessions(userId, res.revokedDevices);
    return { success: true };
  }

  @Get('users/:userId/2fa')
  @ApiOperation({ summary: 'Get 2FA status for a user (Admin)' })
  async getUserTwoFactor(@Param('userId') userId: string) {
    return this.twoFactorService.getStatus(userId);
  }

  @Delete('users/:userId/2fa')
  @ApiOperation({ summary: 'Reset / disable 2FA for a user (Admin emergency override)' })
  async resetUserTwoFactor(@Param('userId') userId: string) {
    return this.twoFactorService.adminDisableTwoFactor(userId);
  }

  @Get('users/:userId/apps')
  @ApiOperation({
    summary: 'List per-app credentials (password/2FA/last login) for a user (Admin)',
  })
  async listUserAppCredentials(@Param('userId') userId: string) {
    const credentials = await this.authManagerRepo.listUserAppCredentials(userId);
    return {
      apps: credentials.map((c) => ({
        id: c.id,
        userId: c.userId,
        appId: c.appId,
        hasPassword: Boolean(c.passwordHash),
        twoFactorEnabled: c.twoFactorEnabled,
        twoFactorMethod: c.twoFactorMethod,
        twoFactorEnabledAt: c.twoFactorEnabledAt,
        backupCodesRemaining: Array.isArray(c.twoFactorBackupCodesHash)
          ? c.twoFactorBackupCodesHash.length
          : 0,
        lastLoginAt: c.lastLoginAt,
        lastLoginMethod: c.lastLoginMethod,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    };
  }

  @Patch('users/:userId/apps/:appId/password')
  @ApiOperation({ summary: 'Set or reset a per-app password for a user (Admin)' })
  async setUserAppPassword(
    @Param('userId') userId: string,
    @Param('appId') appId: string,
    @Body() body: { password?: string },
  ) {
    const password = String(body?.password || '');
    if (password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters.');
    }
    const hash = await this.emailAuthService.hashPassword(password);
    const updated = await this.authManagerRepo.upsertUserAppPassword(userId, appId, hash);
    return {
      success: true,
      appId: updated.appId,
      hasPassword: Boolean(updated.passwordHash),
    };
  }

  @Delete('users/:userId/apps/:appId/2fa')
  @ApiOperation({ summary: 'Reset / disable per-app 2FA for a user (Admin)' })
  async resetUserAppTwoFactor(@Param('userId') userId: string, @Param('appId') appId: string) {
    return this.twoFactorService.adminDisableTwoFactor(userId, appId);
  }

  @Post('users')
  @ApiOperation({ summary: 'Create or invite a new user with email/phone/password/role (Admin)' })
  async createUser(@Body() body: any) {
    const email = body?.email ? String(body.email).trim().toLowerCase() : null;
    const phone = body?.phone ? String(body.phone).trim() : null;
    if (!email && !phone) {
      throw new BadRequestException('Either email or phone is required.');
    }
    const passwordHash = body?.password
      ? await this.emailAuthService.hashPassword(String(body.password))
      : null;

    const provider = email ? 'email' : 'phone';
    const providerAccountId = email || phone!;

    const user = await this.authManagerRepo.createUserWithIdentity({
      email,
      phone,
      fullName: body?.fullName || null,
      passwordHash,
      emailVerified: Boolean(email),
      phoneVerified: Boolean(phone),
      role: body?.role || 'CUSTOMER',
      provider,
      providerAccountId,
      loginMethod: 'ADMIN_CREATED',
    });

    if (email && phone) {
      await this.authManagerRepo.linkIdentity({
        userId: user.id,
        provider: 'phone',
        providerAccountId: phone,
        phone,
        displayName: body?.fullName || null,
        verified: true,
      });
    }

    return user;
  }
}
