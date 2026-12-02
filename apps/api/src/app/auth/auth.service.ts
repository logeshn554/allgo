import { createHmac, randomInt, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { normalizeAppId } from '@org/constants';
import { PrismaService, Role } from '@org/database';
import type { AuthUser, JwtPayload, TokenPair, UserRole } from '@org/types';
import type {
  LoginInput,
  LookupIdentifierInput,
  RegisterInput,
  SendOtpInput,
  VerifyOtpInput,
} from '@org/validation';
import * as argon2 from 'argon2';
import { EmailService } from '../notifications/email/email.service';
import { SmsService } from '../notifications/sms/sms.service';
import { AppAuthPolicyService } from './app-auth-policy.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly policyService: AppAuthPolicyService,
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
  ) {}

  async lookupIdentifier(input: LookupIdentifierInput, rawAppId?: string) {
    const appId = normalizeAppId(input.appId ?? rawAppId);
    const policy = await this.policyService.getEffectivePolicy(appId);
    const trimmed = input.identifier.trim().toLowerCase();
    const identifierType: 'email' | 'phone' = trimmed.includes('@') ? 'email' : 'phone';

    const user =
      identifierType === 'email'
        ? await this.prisma.user
            .findUnique({ where: { email: trimmed }, select: { id: true, passwordHash: true } })
            .catch(() => null)
        : await this.prisma.user
            .findUnique({ where: { phone: trimmed }, select: { id: true, passwordHash: true } })
            .catch(() => null);

    return {
      exists: Boolean(user),
      identifierType,
      normalizedIdentifier: trimmed,
      allowSelfSignup: policy.allowSelfSignup,
      hasPassword: Boolean(user?.passwordHash),
      availableMethods: {
        password: policy.emailPasswordEnabled,
        emailOtp: policy.emailOtpEnabled,
        phoneOtp: policy.phoneOtpEnabled,
      },
    };
  }

  async register(input: RegisterInput, rawAppId?: string, deviceId?: string) {
    const policy = await this.policyService.getEffectivePolicy(rawAppId);
    if (!policy.allowSelfSignup) {
      throw new ForbiddenException('Self-registration is disabled for this application');
    }
    if (!policy.emailPasswordEnabled) {
      throw new ForbiddenException('Email/password registration is disabled for this application');
    }

    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        phone: input.phone ?? null,
        role: input.role as Role,
      },
    });

    const tokens = await this.issueTokenPair(user, policy.appId, deviceId);
    return { user: this.toAuthUser(user), tokens };
  }

  async login(input: LoginInput, rawAppId?: string, deviceId?: string) {
    const policy = await this.policyService.getEffectivePolicy(rawAppId);
    if (!policy.emailPasswordEnabled) {
      throw new ForbiddenException('Email/password login is disabled for this application');
    }

    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.isBlocked) {
      throw new ForbiddenException('Account is blocked or suspended');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokenPair(user, policy.appId, deviceId);
    return { user: this.toAuthUser(user), tokens };
  }

  async sendOtp(input: SendOtpInput, rawAppId?: string) {
    const appId = normalizeAppId(input.appId ?? rawAppId);
    const policy = await this.policyService.getEffectivePolicy(appId);

    if (input.channel === 'phone' && !policy.phoneOtpEnabled) {
      throw new ForbiddenException('Phone OTP is disabled for this application');
    }
    if (input.channel === 'email' && !policy.emailOtpEnabled) {
      throw new ForbiddenException('Email OTP is disabled for this application');
    }

    const code = String(randomInt(100_000, 999_999));
    const codeHash = this.hashSecret(code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await this.prisma.otpChallenge.create({
      data: {
        target: input.target.trim().toLowerCase(),
        channel: input.channel,
        codeHash,
        appId,
        expiresAt,
      },
    });

    if (input.channel === 'phone') {
      await this.smsService.sendOtp(input.target.trim(), code, appId);
    } else if (input.channel === 'email') {
      await this.emailService.sendOtp(input.target.trim(), code, appId);
    }

    const nodeEnv = this.configService.get<string>('app.nodeEnv') ?? 'development';
    if (nodeEnv !== 'production') {
      this.logger.log(`[DEV OTP] ${input.channel}:${input.target} -> ${code}`);
    }

    return {
      sent: true,
      channel: input.channel,
      expiresInSeconds: 300,
    };
  }

  async verifyOtp(input: VerifyOtpInput, rawAppId?: string) {
    const appId = normalizeAppId(input.appId ?? rawAppId);
    const target = input.target.trim().toLowerCase();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        target,
        channel: input.channel,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt < new Date()) {
      throw new BadRequestException('OTP is invalid or expired');
    }
    if (challenge.attempts >= 5) {
      throw new BadRequestException('Maximum OTP verification attempts exceeded');
    }

    const expectedHash = this.hashSecret(input.code);
    if (challenge.codeHash !== expectedHash) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid OTP code');
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let user =
      input.channel === 'phone'
        ? await this.prisma.user.findUnique({ where: { phone: target } })
        : await this.prisma.user.findUnique({ where: { email: target } });

    if (!user) {
      const policy = await this.policyService.getEffectivePolicy(appId);
      if (!policy.allowSelfSignup) {
        throw new ForbiddenException('Account does not exist and self-signup is disabled');
      }
      user = await this.prisma.user.create({
        data: {
          email: input.channel === 'email' ? target : `${randomUUID()}@phone.allgo.local`,
          phone: input.channel === 'phone' ? target : null,
          name: input.name ?? 'Allgo User',
          role: Role.CUSTOMER,
        },
      });
    }

    if (user.isBlocked) {
      throw new ForbiddenException('Account is blocked or suspended');
    }

    const tokens = await this.issueTokenPair(user, appId, input.deviceId);
    return { user: this.toAuthUser(user), tokens };
  }

  async refresh(refreshToken: string) {
    const refreshSecret = this.configService.getOrThrow<string>('auth.refreshSecret');
    try {
      await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashSecret(refreshToken);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh session has been revoked or expired');
    }
    if (session.user.isBlocked) {
      throw new ForbiddenException('Account is blocked or suspended');
    }

    await this.prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokenPair(
      session.user,
      session.appId,
      session.deviceId ?? undefined,
    );
    return { user: this.toAuthUser(session.user), tokens };
  }

  async logout(refreshToken: string) {
    const tokenHash = this.hashSecret(refreshToken);
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.toAuthUser(user);
  }

  private async issueTokenPair(
    user: { id: string; email: string; role: Role },
    appId: string,
    deviceId?: string,
  ): Promise<TokenPair> {
    const accessSecret = this.configService.getOrThrow<string>('auth.accessSecret');
    const refreshSecret = this.configService.getOrThrow<string>('auth.refreshSecret');
    const accessExpiresIn = this.configService.get<string>('auth.accessExpiresIn') ?? '15m';
    const refreshExpiresIn = this.configService.get<string>('auth.refreshExpiresIn') ?? '7d';

    const sessionId = randomUUID();
    const basePayload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role as UserRole,
      sessionId,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(basePayload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn as never,
      }),
      this.jwtService.signAsync(basePayload, {
        secret: refreshSecret,
        expiresIn: refreshExpiresIn as never,
      }),
    ]);

    await this.prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: this.hashSecret(refreshToken),
        appId,
        deviceId: deviceId ?? null,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 900,
    };
  }

  private hashSecret(value: string): string {
    const pepper = this.configService.getOrThrow<string>('auth.otpPepper');
    return createHmac('sha256', pepper).update(value).digest('hex');
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    name: string;
    phone: string | null;
    role: Role;
    createdAt: Date;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role as UserRole,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
