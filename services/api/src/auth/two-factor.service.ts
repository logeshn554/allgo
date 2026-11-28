import crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '../config/config.service.js';
import { IndiaDltSmsGateway } from '../notifications/sms/india-dlt-sms.gateway.js';
import { DLT_TEMPLATES } from '../notifications/sms/sms-gateway.interface.js';
import { RedisService } from '../redis/redis.service.js';
import { AppAuthPolicyService, normalizeAppId } from './app-auth-policy.service.js';
import {
  AuthManagerRepository,
  ExtendedUserEntity,
  TwoFactorMethod,
  TwoFactorPolicy,
  UserAppCredentialRecord,
} from './data/auth-manager.repository.js';
import { parseDeviceName } from './device-utils.js';
import { AuthTokens, TokenSessionService } from './token-session.service.js';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  verifyAndConsumeBackupCode,
  verifyTotpCode,
} from './totp.util.js';

export type TwoFactorChallengeMethod = 'totp' | 'phone_otp' | 'email_otp' | 'backup_code';

export interface TwoFactorChallengeResponse {
  requiresTwoFactor: true;
  twoFactorToken: string;
  appId: string;
  methods: TwoFactorChallengeMethod[];
  preferredMethod: TwoFactorChallengeMethod;
  maskedPhone?: string | null;
  maskedEmail?: string | null;
  user: {
    id: string;
    phone: string;
    email?: string | null;
    fullName?: string | null;
    status: string;
    roles: string[];
    defaultLanguage: string;
  };
}

interface StoredTwoFactorChallenge {
  userId: string;
  appId: string;
  deviceId: string;
  platform: string;
  ipAddress: string | null;
  userAgent: string | null;
  loginMethod: string;
  attempts: number;
  methods: TwoFactorChallengeMethod[];
}

const MAX_2FA_ATTEMPTS = 5;

function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return '••••';
  return `${phone.slice(0, 3)} ••••••${phone.slice(-4)}`;
}

function maskEmail(email?: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

@Injectable()
export class TwoFactorService {
  private readonly logger = new Logger(TwoFactorService.name);
  private readonly dltSmsGateway: IndiaDltSmsGateway;

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly authManagerRepo: AuthManagerRepository,
    private readonly tokenSessionService: TokenSessionService,
    @Optional() private readonly appPolicyService?: AppAuthPolicyService,
    @Optional() dltSmsGateway?: IndiaDltSmsGateway,
  ) {
    this.dltSmsGateway = dltSmsGateway || new IndiaDltSmsGateway(this.config);
  }

  private hashOtp(code: string, scope: string): string {
    return crypto
      .createHmac('sha256', this.config.otpPepper)
      .update(`${scope}:${code}`)
      .digest('hex');
  }

  isTwoFactorRequiredForLogin(
    user: Pick<
      ExtendedUserEntity,
      'twoFactorEnabled' | 'twoFactorMethod' | 'twoFactorSecretEncrypted'
    >,
    policy: TwoFactorPolicy,
    appCred?: UserAppCredentialRecord | null,
  ): boolean {
    if (policy === 'DISABLED') return false;
    const enabled = appCred ? appCred.twoFactorEnabled : Boolean(user.twoFactorEnabled);
    if (!enabled) return false;
    const method = appCred?.twoFactorMethod || user.twoFactorMethod || 'TOTP';
    if (method === 'PHONE_OTP' || method === 'EMAIL_OTP') return true;
    const secret = appCred ? appCred.twoFactorSecretEncrypted : user.twoFactorSecretEncrypted;
    return Boolean(secret);
  }

  isTwoFactorSetupRequired(
    user: Pick<ExtendedUserEntity, 'twoFactorEnabled' | 'roles'>,
    policy: TwoFactorPolicy,
    appCred?: UserAppCredentialRecord | null,
  ): boolean {
    const enabled = appCred ? appCred.twoFactorEnabled : Boolean(user.twoFactorEnabled);
    if (enabled) return false;
    if (policy === 'REQUIRED_FOR_ALL') return true;
    if (policy === 'REQUIRED_FOR_ADMINS' && user.roles?.includes('ADMIN')) return true;
    return false;
  }

  async createLoginChallenge(
    user: ExtendedUserEntity,
    meta: {
      appId?: string;
      deviceId?: string;
      platform?: string;
      ipAddress?: string | null;
      userAgent?: string | null;
      loginMethod: string;
    },
  ): Promise<TwoFactorChallengeResponse> {
    const appId = normalizeAppId(meta.appId);
    const [appCred, policy] = await Promise.all([
      appId !== 'default'
        ? this.authManagerRepo.getUserAppCredential(user.id, appId)
        : Promise.resolve(null),
      this.appPolicyService
        ? this.appPolicyService.getEffectivePolicy(appId)
        : Promise.resolve(null),
    ]);

    const allowedSteps = policy?.twoStepMethods ?? ['totp', 'phone_otp', 'email_otp'];
    const hasTotp = Boolean(
      (appCred?.twoFactorEnabled && appCred.twoFactorSecretEncrypted) ||
        (user.twoFactorEnabled && user.twoFactorSecretEncrypted),
    );
    const methods: TwoFactorChallengeMethod[] = [];
    if (hasTotp && allowedSteps.includes('totp')) {
      methods.push('totp');
    }
    if (user.phone && allowedSteps.includes('phone_otp')) {
      methods.push('phone_otp');
    }
    if (user.email && allowedSteps.includes('email_otp')) {
      methods.push('email_otp');
    }
    if (hasTotp) {
      methods.push('backup_code');
    }
    if (methods.length === 0) {
      methods.push('totp', 'backup_code');
    }

    const configuredMethod = appCred?.twoFactorMethod || user.twoFactorMethod;
    let preferredMethod: TwoFactorChallengeMethod = methods[0]!;
    if (configuredMethod === 'PHONE_OTP' && methods.includes('phone_otp')) {
      preferredMethod = 'phone_otp';
    } else if (configuredMethod === 'EMAIL_OTP' && methods.includes('email_otp')) {
      preferredMethod = 'email_otp';
    } else if (configuredMethod === 'TOTP' && methods.includes('totp')) {
      preferredMethod = 'totp';
    }

    const twoFactorToken = crypto.randomBytes(32).toString('hex');
    const payload: StoredTwoFactorChallenge = {
      userId: user.id,
      appId,
      deviceId: meta.deviceId || 'web_browser',
      platform: meta.platform || 'WEB',
      ipAddress: meta.ipAddress || null,
      userAgent: meta.userAgent || null,
      loginMethod: meta.loginMethod,
      attempts: 0,
      methods,
    };

    await this.redis.setex(`2fa:challenge:${twoFactorToken}`, 300, JSON.stringify(payload));

    return {
      requiresTwoFactor: true,
      twoFactorToken,
      appId,
      methods,
      preferredMethod,
      maskedPhone: methods.includes('phone_otp') ? maskPhone(user.phone) : null,
      maskedEmail: methods.includes('email_otp') ? maskEmail(user.email) : null,
      user: {
        id: user.id,
        phone: user.phone || '',
        email: user.email || null,
        fullName: user.fullName || null,
        status: user.status,
        roles: user.roles,
        defaultLanguage: user.defaultLanguage || 'en',
      },
    };
  }

  async sendTwoFactorOtp(
    twoFactorToken: string,
    channel: 'phone' | 'email',
  ): Promise<{
    sent: boolean;
    channel: 'phone' | 'email';
    destination: string | null;
    expiresIn: number;
  }> {
    const token = (twoFactorToken || '').trim();
    if (!token) {
      throw new BadRequestException('Two-factor challenge token is required.');
    }
    if (channel !== 'phone' && channel !== 'email') {
      throw new BadRequestException('Channel must be "phone" or "email".');
    }

    const key = `2fa:challenge:${token}`;
    const raw = await this.redis.get(key);
    if (!raw) {
      throw new UnauthorizedException('Two-factor session expired. Please sign in again.');
    }

    const challenge: StoredTwoFactorChallenge = JSON.parse(raw);
    const expectedMethod: TwoFactorChallengeMethod =
      channel === 'phone' ? 'phone_otp' : 'email_otp';
    if (!challenge.methods.includes(expectedMethod)) {
      throw new ForbiddenException(`Two-step ${channel} OTP is not enabled for this session.`);
    }

    const user = await this.authManagerRepo.findUserById(challenge.userId);
    if (!user) {
      throw new UnauthorizedException('User account not found.');
    }
    if (channel === 'phone' && !user.phone) {
      throw new BadRequestException('No phone number is linked to this account.');
    }
    if (channel === 'email' && !user.email) {
      throw new BadRequestException('No email address is linked to this account.');
    }

    const cooldownKey = `2fa:otp:cooldown:${token}:${channel}`;
    if (await this.redis.get(cooldownKey)) {
      throw new BadRequestException('Please wait 30 seconds before requesting another code.');
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const otpKey = `2fa:otp:${token}:${channel}`;
    await this.redis.setex(otpKey, 300, this.hashOtp(code, `${token}:${channel}`));
    await this.redis.setex(cooldownKey, 30, '1');

    if (channel === 'phone' && user.phone) {
      await this.dltSmsGateway.sendCriticalAlert(
        user.phone,
        `Your AllGo two-step verification code is ${code}. Valid for 5 minutes.`,
        { dltTemplateId: DLT_TEMPLATES.OTP_VERIFICATION },
      );
      if (!this.config.isProduction) {
        this.logger.log(`[DEV 2FA PHONE OTP] ${user.phone} -> ${code}`);
      }
      return {
        sent: true,
        channel: 'phone',
        destination: maskPhone(user.phone),
        expiresIn: 300,
      };
    }

    if (!this.config.isProduction) {
      this.logger.log(`[DEV 2FA EMAIL OTP] ${user.email} -> ${code}`);
    }
    return {
      sent: true,
      channel: 'email',
      destination: maskEmail(user.email),
      expiresIn: 300,
    };
  }

  async verifyLoginChallenge(input: {
    twoFactorToken: string;
    code: string;
    method?: TwoFactorChallengeMethod;
    isBackupCode?: boolean;
  }): Promise<AuthTokens> {
    const token = (input.twoFactorToken || '').trim();
    const code = (input.code || '').trim();
    if (!token) {
      throw new BadRequestException('Two-factor challenge token is required.');
    }
    if (!code) {
      throw new BadRequestException('Verification code is required.');
    }

    const key = `2fa:challenge:${token}`;
    const raw = await this.redis.get(key);
    if (!raw) {
      throw new UnauthorizedException('Two-factor session expired. Please sign in again.');
    }

    const challenge: StoredTwoFactorChallenge = JSON.parse(raw);
    if (challenge.attempts >= MAX_2FA_ATTEMPTS) {
      await this.redis.del(key);
      throw new UnauthorizedException('Too many failed 2FA attempts. Please sign in again.');
    }

    const user = await this.authManagerRepo.findUserById(challenge.userId);
    if (!user) {
      await this.redis.del(key);
      throw new UnauthorizedException('Two-factor authentication is not active for this account.');
    }

    if (user.status === 'BLOCKED' || user.status === 'SUSPENDED') {
      await this.redis.del(key);
      throw new ForbiddenException(`Account is ${user.status.toLowerCase()}.`);
    }

    const appCred =
      challenge.appId !== 'default'
        ? await this.authManagerRepo.getUserAppCredential(user.id, challenge.appId)
        : null;

    let verified = false;
    const method = input.method;

    if (method === 'phone_otp' || method === 'email_otp') {
      const channel = method === 'phone_otp' ? 'phone' : 'email';
      const otpKey = `2fa:otp:${token}:${channel}`;
      const storedHash = await this.redis.get(otpKey);
      if (storedHash) {
        const candidateHash = this.hashOtp(code, `${token}:${channel}`);
        const a = Buffer.from(storedHash, 'utf8');
        const b = Buffer.from(candidateHash, 'utf8');
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          verified = true;
          await this.redis.del(otpKey);
        }
      }
    } else {
      const secretEncrypted = appCred?.twoFactorSecretEncrypted || user.twoFactorSecretEncrypted;
      const backupHashes =
        (appCred?.twoFactorBackupCodesHash?.length
          ? appCred.twoFactorBackupCodesHash
          : user.twoFactorBackupCodesHash) || [];

      const looksLikeTotp = /^\d{6}$/.test(code) && !input.isBackupCode && method !== 'backup_code';

      if (looksLikeTotp && secretEncrypted) {
        const secret = this.authManagerRepo.decryptSecret(secretEncrypted);
        if (secret) {
          verified = verifyTotpCode(secret, code, 1);
        }
      } else if (backupHashes.length > 0) {
        const backupResult = verifyAndConsumeBackupCode(code, backupHashes, this.config.otpPepper);
        if (backupResult.valid) {
          verified = true;
          if (appCred?.twoFactorSecretEncrypted) {
            await this.authManagerRepo.updateUserAppTwoFactor(user.id, challenge.appId, {
              twoFactorEnabled: true,
              twoFactorBackupCodesHash: backupResult.remainingHashes,
            });
          } else {
            await this.authManagerRepo.updateBackupCodeHashes(
              user.id,
              backupResult.remainingHashes,
            );
          }
        }
      }
    }

    if (!verified) {
      challenge.attempts += 1;
      if (challenge.attempts >= MAX_2FA_ATTEMPTS) {
        await this.redis.del(key);
        throw new UnauthorizedException('Too many failed 2FA attempts. Please sign in again.');
      }
      await this.redis.setex(key, 300, JSON.stringify(challenge));
      throw new BadRequestException('Invalid two-factor authentication code.');
    }

    await this.redis.del(key);
    await this.authManagerRepo.recordLoginAudit(user.id, `${challenge.loginMethod}_2FA`);
    if (challenge.appId !== 'default') {
      await this.authManagerRepo.recordUserAppLogin(
        user.id,
        challenge.appId,
        `${challenge.loginMethod}_2FA`,
      );
    }

    const sid = crypto.randomUUID();
    const accessToken = this.tokenSessionService.generateAccessToken(user, challenge.deviceId, sid);
    const refreshToken = this.tokenSessionService.generateRefreshToken(user, challenge.deviceId);
    await this.tokenSessionService.markSessionActive(user.id, challenge.deviceId, sid);

    const { evictedDevices } = await this.authManagerRepo.recordDeviceWithMetadata({
      userId: user.id,
      deviceId: challenge.deviceId,
      platform: challenge.platform,
      refreshToken,
      deviceName: parseDeviceName(challenge.userAgent, challenge.platform),
      ipAddress: challenge.ipAddress,
      userAgent: challenge.userAgent,
      loginMethod: `${challenge.loginMethod}_2FA`,
    });
    for (const evicted of evictedDevices) {
      await this.tokenSessionService.invalidateDeviceSession(
        user.id,
        evicted.deviceId,
        evicted.sessionTokenHash,
      );
    }

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: user.id,
        phone: user.phone || '',
        email: user.email || null,
        fullName: user.fullName || null,
        avatarUrl: user.avatarUrl || null,
        status: user.status,
        roles: user.roles,
        defaultLanguage: user.defaultLanguage || 'en',
      },
    };
  }

  async getStatus(userId: string, rawAppId?: string) {
    const appId = normalizeAppId(rawAppId);
    const [user, settings, policy, appCred] = await Promise.all([
      this.authManagerRepo.findUserById(userId),
      this.authManagerRepo.getSettings(),
      this.appPolicyService
        ? this.appPolicyService.getEffectivePolicy(appId)
        : Promise.resolve(null),
      appId !== 'default'
        ? this.authManagerRepo.getUserAppCredential(userId, appId)
        : Promise.resolve(null),
    ]);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const effectivePolicy = policy?.twoFactorPolicy ?? settings.twoFactorPolicy;
    const enabled = appCred ? appCred.twoFactorEnabled : Boolean(user.twoFactorEnabled);
    const method = appCred?.twoFactorMethod || user.twoFactorMethod || (enabled ? 'TOTP' : null);
    const backupCodesRemaining = appCred
      ? appCred.twoFactorBackupCodesHash.length
      : Array.isArray(user.twoFactorBackupCodesHash)
        ? user.twoFactorBackupCodesHash.length
        : 0;

    return {
      appId,
      enabled,
      method,
      enabledAt: appCred?.twoFactorEnabledAt || user.twoFactorEnabledAt || null,
      backupCodesRemaining,
      policy: effectivePolicy,
      setupRequired: this.isTwoFactorSetupRequired(user, effectivePolicy, appCred),
    };
  }

  async beginSetup(
    userId: string,
    rawAppId?: string,
  ): Promise<{ secret: string; otpAuthUri: string }> {
    const appId = normalizeAppId(rawAppId);
    const [user, settings, policy] = await Promise.all([
      this.authManagerRepo.findUserById(userId),
      this.authManagerRepo.getSettings(),
      this.appPolicyService
        ? this.appPolicyService.getEffectivePolicy(appId)
        : Promise.resolve(null),
    ]);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const effectivePolicy = policy?.twoFactorPolicy ?? settings.twoFactorPolicy;
    if (effectivePolicy === 'DISABLED') {
      throw new ForbiddenException('Two-factor authentication is disabled by administrator.');
    }
    if (this.appPolicyService) {
      await this.appPolicyService.assertTwoStepMethodAllowed(appId, 'totp');
    }

    const secret = generateTotpSecret(20);
    const accountName = user.email || user.phone || user.id;
    const otpAuthUri = buildOtpAuthUri({
      secret,
      accountName,
      issuer: 'AllGo',
    });

    await this.redis.setex(`2fa:setup:${userId}`, 600, secret);
    return { secret, otpAuthUri };
  }

  async confirmEnable(
    userId: string,
    code: string,
    rawAppId?: string,
  ): Promise<{ enabled: boolean; backupCodes: string[] }> {
    const cleaned = (code || '').trim();
    if (!/^\d{6}$/.test(cleaned)) {
      throw new BadRequestException('Enter the 6-digit code from your authenticator app.');
    }

    const pendingSecret = await this.redis.get(`2fa:setup:${userId}`);
    if (!pendingSecret) {
      throw new BadRequestException('Two-factor setup session expired. Please start setup again.');
    }

    if (!verifyTotpCode(pendingSecret, cleaned, 1)) {
      throw new BadRequestException(
        'Invalid verification code. Please check your authenticator clock and try again.',
      );
    }

    const encryptedSecret = this.authManagerRepo.encryptSecret(pendingSecret);
    const backupCodes = generateBackupCodes(8);
    const hashes = backupCodes.map((c) => hashBackupCode(c, this.config.otpPepper));

    const appId = normalizeAppId(rawAppId);
    if (appId !== 'default') {
      await this.authManagerRepo.updateUserAppTwoFactor(userId, appId, {
        twoFactorEnabled: true,
        twoFactorMethod: 'TOTP',
        twoFactorSecretEncrypted: encryptedSecret,
        twoFactorBackupCodesHash: hashes,
        twoFactorEnabledAt: new Date().toISOString(),
      });
    } else {
      await this.authManagerRepo.enableTwoFactor(userId, encryptedSecret, hashes);
    }
    await this.redis.del(`2fa:setup:${userId}`);

    return { enabled: true, backupCodes };
  }

  async enableTwoStepOtp(
    userId: string,
    method: 'phone_otp' | 'email_otp',
    rawAppId?: string,
  ): Promise<{ enabled: boolean; method: TwoFactorMethod; appId: string }> {
    const appId = normalizeAppId(rawAppId);
    if (this.appPolicyService) {
      await this.appPolicyService.assertTwoStepMethodAllowed(appId, method);
    }
    const user = await this.authManagerRepo.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    if (method === 'phone_otp' && !user.phone) {
      throw new BadRequestException('Link a phone number before enabling Phone Two-Step OTP.');
    }
    if (method === 'email_otp' && !user.email) {
      throw new BadRequestException('Link an email address before enabling Email Two-Step OTP.');
    }

    const dbMethod: TwoFactorMethod = method === 'phone_otp' ? 'PHONE_OTP' : 'EMAIL_OTP';
    if (appId !== 'default') {
      await this.authManagerRepo.updateUserAppTwoFactor(userId, appId, {
        twoFactorEnabled: true,
        twoFactorMethod: dbMethod,
        twoFactorEnabledAt: new Date().toISOString(),
      });
    } else {
      await this.authManagerRepo.enableTwoStepMethod(userId, dbMethod);
    }

    return { enabled: true, method: dbMethod, appId };
  }

  async disableTwoStepOtp(
    userId: string,
    rawAppId?: string,
  ): Promise<{ enabled: boolean; appId: string }> {
    const appId = normalizeAppId(rawAppId);
    const [user, settings, policy] = await Promise.all([
      this.authManagerRepo.findUserById(userId),
      this.authManagerRepo.getSettings(),
      this.appPolicyService
        ? this.appPolicyService.getEffectivePolicy(appId)
        : Promise.resolve(null),
    ]);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const effectivePolicy = policy?.twoFactorPolicy ?? settings.twoFactorPolicy;
    const policyRequires =
      effectivePolicy === 'REQUIRED_FOR_ALL' ||
      (effectivePolicy === 'REQUIRED_FOR_ADMINS' && user.roles?.includes('ADMIN'));
    if (policyRequires) {
      throw new ForbiddenException(
        'Two-factor authentication is required by policy and cannot be disabled.',
      );
    }
    if (appId !== 'default') {
      await this.authManagerRepo.updateUserAppTwoFactor(userId, appId, {
        twoFactorEnabled: false,
        twoFactorMethod: null,
        twoFactorSecretEncrypted: null,
        twoFactorBackupCodesHash: [],
        twoFactorEnabledAt: null,
      });
    } else {
      await this.authManagerRepo.disableTwoFactor(userId);
    }
    return { enabled: false, appId };
  }

  async disable(userId: string, code: string, rawAppId?: string): Promise<{ enabled: boolean }> {
    const appId = normalizeAppId(rawAppId);
    const [user, settings, policy, appCred] = await Promise.all([
      this.authManagerRepo.findUserById(userId),
      this.authManagerRepo.getSettings(),
      this.appPolicyService
        ? this.appPolicyService.getEffectivePolicy(appId)
        : Promise.resolve(null),
      appId !== 'default'
        ? this.authManagerRepo.getUserAppCredential(userId, appId)
        : Promise.resolve(null),
    ]);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const enabled = appCred ? appCred.twoFactorEnabled : Boolean(user.twoFactorEnabled);
    const secretEnc = appCred ? appCred.twoFactorSecretEncrypted : user.twoFactorSecretEncrypted;
    if (!enabled || !secretEnc) {
      return { enabled: false };
    }

    const effectivePolicy = policy?.twoFactorPolicy ?? settings.twoFactorPolicy;
    const policyRequires =
      effectivePolicy === 'REQUIRED_FOR_ALL' ||
      (effectivePolicy === 'REQUIRED_FOR_ADMINS' && user.roles?.includes('ADMIN'));
    if (policyRequires) {
      throw new ForbiddenException(
        'Two-factor authentication is required by your organization policy and cannot be disabled.',
      );
    }

    const cleaned = (code || '').trim();
    if (!cleaned) {
      throw new BadRequestException('Enter an authenticator or backup code to disable 2FA.');
    }

    const secret = this.authManagerRepo.decryptSecret(secretEnc);
    const isTotpValid =
      secret && /^\d{6}$/.test(cleaned) ? verifyTotpCode(secret, cleaned, 1) : false;
    const backupHashes =
      (appCred ? appCred.twoFactorBackupCodesHash : user.twoFactorBackupCodesHash) || [];
    const isBackupValid = !isTotpValid
      ? verifyAndConsumeBackupCode(cleaned, backupHashes, this.config.otpPepper).valid
      : false;

    if (!isTotpValid && !isBackupValid) {
      throw new BadRequestException('Invalid verification code.');
    }

    if (appId !== 'default') {
      await this.authManagerRepo.updateUserAppTwoFactor(userId, appId, {
        twoFactorEnabled: false,
        twoFactorMethod: null,
        twoFactorSecretEncrypted: null,
        twoFactorBackupCodesHash: [],
        twoFactorEnabledAt: null,
      });
    } else {
      await this.authManagerRepo.disableTwoFactor(userId);
    }
    return { enabled: false };
  }

  async regenerateBackupCodes(userId: string, code: string): Promise<{ backupCodes: string[] }> {
    const user = await this.authManagerRepo.findUserById(userId);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecretEncrypted) {
      throw new BadRequestException('Two-factor authentication is not enabled.');
    }

    const secret = this.authManagerRepo.decryptSecret(user.twoFactorSecretEncrypted);
    if (!secret || !verifyTotpCode(secret, (code || '').trim(), 1)) {
      throw new BadRequestException('Invalid 6-digit authenticator code.');
    }

    const backupCodes = generateBackupCodes(8);
    const hashes = backupCodes.map((c) => hashBackupCode(c, this.config.otpPepper));
    await this.authManagerRepo.updateBackupCodeHashes(userId, hashes);

    return { backupCodes };
  }

  async adminDisableTwoFactor(userId: string, rawAppId?: string): Promise<{ success: boolean }> {
    const user = await this.authManagerRepo.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const appId = normalizeAppId(rawAppId);
    if (appId !== 'default') {
      await this.authManagerRepo.updateUserAppTwoFactor(userId, appId, {
        twoFactorEnabled: false,
        twoFactorMethod: null,
        twoFactorSecretEncrypted: null,
        twoFactorBackupCodesHash: [],
        twoFactorEnabledAt: null,
      });
      return { success: true };
    }
    await this.authManagerRepo.disableTwoFactor(userId);
    return { success: true };
  }
}
