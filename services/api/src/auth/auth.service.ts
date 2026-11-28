import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '../config/config.service.js';
import { DatabaseService } from '../database/database.service.js';
import { RedisService } from '../redis/redis.service.js';
import { LocalOtpDeliveryAdapter } from './adapters/local-otp-delivery.adapter.js';
import { AppAuthPolicyService, normalizeAppId } from './app-auth-policy.service.js';
import { AuthManagerRepository } from './data/auth-manager.repository.js';
import { AuthRepository, UserEntity } from './data/auth.repository.js';
import { SendOtpDto } from './dto/send-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { OtpService } from './otp.service.js';
import { AuthTokens, TokenSessionService } from './token-session.service.js';
import { TwoFactorChallengeResponse, TwoFactorService } from './two-factor.service.js';

export { AuthTokens };

@Injectable()
export class AuthService {
  private readonly authRepo: AuthRepository;
  private readonly otpService: OtpService;
  private readonly tokenSessionService: TokenSessionService;

  constructor(
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly otpAdapter: LocalOtpDeliveryAdapter,
    @Optional() authRepo?: AuthRepository,
    @Optional() otpService?: OtpService,
    @Optional() tokenSessionService?: TokenSessionService,
    @Optional() private readonly authManagerRepo?: AuthManagerRepository,
    @Optional() private readonly twoFactorService?: TwoFactorService,
    @Optional() private readonly appPolicyService?: AppAuthPolicyService,
  ) {
    if (authRepo && otpService && tokenSessionService) {
      this.authRepo = authRepo;
      this.otpService = otpService;
      this.tokenSessionService = tokenSessionService;
    } else {
      this.authRepo = new AuthRepository(this.db);
      this.otpService = new OtpService(this.config, this.redis, this.otpAdapter);
      this.tokenSessionService = new TokenSessionService(
        this.config,
        this.redis,
        this.authRepo,
        this.otpService,
      );
    }
  }

  validateIndianPhone(phone: string): string {
    return this.otpService.validateIndianPhone(phone);
  }

  async sendOtp(
    dto: SendOtpDto,
    clientIp = '127.0.0.1',
    rawAppId?: string,
  ): Promise<{ status: string; cooldownSeconds: number }> {
    if (this.appPolicyService) {
      await this.appPolicyService.assertPhoneOtpAllowed(rawAppId);
    } else if (this.authManagerRepo) {
      const settings = await this.authManagerRepo.getSettings();
      if (!settings.phoneOtpEnabled) {
        throw new ForbiddenException('Phone OTP authentication is currently disabled.');
      }
    }
    return this.otpService.sendOtp(dto, clientIp);
  }

  async verifyOtp(
    dto: VerifyOtpDto,
    meta?: { ipAddress?: string | null; userAgent?: string | null; appId?: string },
  ): Promise<AuthTokens | TwoFactorChallengeResponse> {
    const appId = normalizeAppId(meta?.appId);
    if (this.appPolicyService) {
      await this.appPolicyService.assertPhoneOtpAllowed(appId);
    }
    if (this.twoFactorService && this.authManagerRepo) {
      const policy = this.appPolicyService
        ? await this.appPolicyService.getEffectivePolicy(appId)
        : null;
      const settings = await this.authManagerRepo.getSettings();
      if (!(policy ? policy.phoneOtpEnabled : settings.phoneOtpEnabled)) {
        throw new ForbiddenException('Phone OTP authentication is currently disabled.');
      }
      const user = await this.tokenSessionService.verifyOtpAndLoadUser(dto, {
        allowSelfSignup: policy ? policy.allowSelfSignup : settings.allowSelfSignup,
      });
      const extUser = await this.authManagerRepo.findUserById(user.id);
      const appCred =
        extUser && appId !== 'default'
          ? await this.authManagerRepo.getUserAppCredential(extUser.id, appId)
          : null;
      const twoFactorPolicy = policy?.twoFactorPolicy || settings.twoFactorPolicy;

      if (
        extUser &&
        this.twoFactorService.isTwoFactorRequiredForLogin(extUser, twoFactorPolicy, appCred)
      ) {
        return this.twoFactorService.createLoginChallenge(extUser, {
          appId,
          deviceId: dto.deviceId,
          platform: dto.platform || 'WEB',
          ipAddress: meta?.ipAddress || null,
          userAgent: meta?.userAgent || null,
          loginMethod: 'PHONE_OTP',
        });
      }
      await this.authManagerRepo.recordLoginAudit(user.id, 'PHONE_OTP', 'phone', user.phone);
      if (appId !== 'default') {
        await this.authManagerRepo.recordUserAppLogin(user.id, appId, 'PHONE_OTP');
      }
      return this.tokenSessionService.issueSessionTokens(extUser || user, dto, {
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
        loginMethod: 'PHONE_OTP',
      });
    }
    return this.tokenSessionService.verifyOtp(dto);
  }

  async refreshToken(refreshTokenString: string, deviceId?: string): Promise<AuthTokens> {
    return this.tokenSessionService.refreshToken(refreshTokenString, deviceId);
  }

  async logout(
    token: string,
    userId: string,
    deviceId?: string,
    refreshToken?: string,
    sessionToken?: string,
  ): Promise<{ success: boolean }> {
    return this.tokenSessionService.logout(token, userId, deviceId, refreshToken, sessionToken);
  }

  async issueWebSession(
    user: any,
    meta: {
      deviceId?: string;
      appId?: string;
      platform?: string;
      ipAddress?: string | null;
      userAgent?: string | null;
      loginMethod: string;
      refreshToken?: string | null;
      trustDevice?: boolean;
    },
  ) {
    return this.tokenSessionService.createWebSession(user, meta);
  }

  async findOrCreateUser(phone: string): Promise<UserEntity> {
    const existing = await this.authRepo.findUserByPhone(phone);
    if (existing) {
      return existing;
    }
    return this.authRepo.createUserWithCustomerRole(phone);
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    return this.authRepo.findUserById(userId);
  }

  getDevOtpAdapter(): LocalOtpDeliveryAdapter {
    return this.otpService.getDevOtpAdapter();
  }

  async listSessions(userId: string): Promise<any[]> {
    if (this.authManagerRepo) {
      return this.authManagerRepo.listDevicesForUser(userId);
    }
    return this.authRepo.listDeviceSessions(userId);
  }

  async revokeSession(userId: string, deviceId?: string): Promise<{ success: boolean }> {
    if (deviceId) {
      let sessionTokenHash: string | null = null;
      if (this.authManagerRepo) {
        const res = await this.authManagerRepo.revokeDeviceForUser(userId, deviceId);
        sessionTokenHash = res.sessionTokenHash || null;
      }
      await this.authRepo.deleteDeviceSession(userId, deviceId);
      await this.tokenSessionService.invalidateDeviceSession(userId, deviceId, sessionTokenHash);
      return { success: true };
    }

    let revokedDevices: Array<{ deviceId: string; sessionTokenHash?: string | null }> = [];
    if (this.authManagerRepo) {
      const res = await this.authManagerRepo.revokeAllDevicesForUser(userId);
      revokedDevices = res.revokedDevices;
    }
    await this.authRepo.deleteDeviceSession(userId);
    await this.tokenSessionService.invalidateAllUserSessions(userId, revokedDevices);
    return { success: true };
  }

  async revokeOtherSessions(
    userId: string,
    currentDeviceId?: string | null,
  ): Promise<{ success: boolean; revokedCount: number }> {
    if (!currentDeviceId) {
      await this.revokeSession(userId);
      return { success: true, revokedCount: 0 };
    }
    let revokedDevices: Array<{ deviceId: string; sessionTokenHash?: string | null }> = [];
    if (this.authManagerRepo) {
      const res = await this.authManagerRepo.revokeOtherDevicesForUser(userId, currentDeviceId);
      revokedDevices = res.revokedDevices;
    }
    for (const d of revokedDevices) {
      await this.tokenSessionService.invalidateDeviceSession(
        userId,
        d.deviceId,
        d.sessionTokenHash,
      );
    }
    return { success: true, revokedCount: revokedDevices.length };
  }

  async setDeviceTrust(
    userId: string,
    deviceId: string,
    trusted: boolean,
  ): Promise<{ success: boolean; deviceId: string; isTrusted: boolean }> {
    if (!this.authManagerRepo) {
      return { success: true, deviceId, isTrusted: trusted };
    }
    const res = await this.authManagerRepo.setDeviceTrust(userId, deviceId, trusted);
    await this.authManagerRepo.recordSecurityEvent({
      userId,
      deviceId,
      eventType: trusted ? 'DEVICE_TRUSTED' : 'DEVICE_UNTRUSTED',
    });
    return res;
  }

  async listSecurityEvents(userId: string, limit = 20) {
    if (!this.authManagerRepo) return [];
    return this.authManagerRepo.listSecurityEventsForUser(userId, limit);
  }
}
