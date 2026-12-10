import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { admin } from 'better-auth/plugins/admin';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { bearer } from 'better-auth/plugins/bearer';
import { organization } from 'better-auth/plugins/organization';
import { phoneNumber } from 'better-auth/plugins/phone-number';
import {
  ALL_PLATFORM_ROLES,
  APP_IDS,
  NOTIFICATION_CHANNELS,
  OTP_EXPIRY_SECONDS,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
} from '@org/constants';
import {
  deviceSecurityEvents,
  deviceSessions,
  eq,
  getDb,
  platformStaffProfiles,
  user,
  userDevices,
  verification,
} from '@org/database';
import { getBetterAuthTrustedOrigins, getServerEnv } from '@org/env';
import { dispatchNotification, sendOtpSms } from '@org/notifications';
import { generatePlaceholderEmail, normalizePhoneNumber } from '@org/utils';

const ADMIN_ONLY_PATHS = new Set([
  '/sign-in/email',
  '/sign-in/phone-number',
  '/request-password-reset',
  '/forget-password',
  '/reset-password',
  '/phone-number/request-password-reset',
  '/phone-number/reset-password',
]);

async function isAuthorizedPlatformAdminByColumn(
  column: typeof user.email | typeof user.phoneNumber,
  value: string,
): Promise<boolean> {
  const db = getDb();
  const [foundUser] = await db
    .select({
      id: user.id,
      role: user.role,
      banned: user.banned,
    })
    .from(user)
    .where(eq(column, value))
    .limit(1);

  if (!foundUser || foundUser.banned) {
    return false;
  }

  const [staff] = await db
    .select({ id: platformStaffProfiles.id, status: platformStaffProfiles.status })
    .from(platformStaffProfiles)
    .where(eq(platformStaffProfiles.userId, foundUser.id))
    .limit(1);

  if (staff && staff.status === 'active') {
    return true;
  }

  return Boolean(
    foundUser.role && (ALL_PLATFORM_ROLES as readonly string[]).includes(foundUser.role),
  );
}

async function isAuthorizedPlatformAdminEmail(email: string): Promise<boolean> {
  return isAuthorizedPlatformAdminByColumn(user.email, email.trim().toLowerCase());
}

async function isAuthorizedPlatformAdminPhone(phone: string): Promise<boolean> {
  return isAuthorizedPlatformAdminByColumn(user.phoneNumber, normalizePhoneNumber(phone));
}

export function createAuthServer() {
  const env = getServerEnv();
  const db = getDb();
  const trustedOrigins = getBetterAuthTrustedOrigins(env);

  return betterAuth({
    appName: env.APP_NAME || 'AllGo Platform',
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: 'pg',
    }),
    trustedOrigins: [...trustedOrigins, 'exp://*'],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      sendResetPassword: async ({ user: targetUser, url }) => {
        // Silently skip dispatch for non-admin accounts so password reset never leaks account existence
        const allowed = await isAuthorizedPlatformAdminEmail(targetUser.email);
        if (!allowed) {
          return;
        }
        await dispatchNotification({
          userId: targetUser.id,
          channel: NOTIFICATION_CHANNELS.EMAIL,
          recipient: targetUser.email,
          templateKey: 'admin_password_reset',
          title: 'Reset your AllGo Admin password',
          body: `Reset your AllGo Admin Console password using this link: ${url}`,
          metadata: {
            name: targetUser.name,
            resetUrl: url,
          },
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // 24 hours
      freshAge: 60 * 60, // 1 hour
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        strategy: 'compact',
      },
    },
    rateLimit: {
      enabled: env.NODE_ENV !== 'test',
      window: 60,
      max: 60,
      storage: 'memory',
      customRules: {
        '/phone-number/send-otp': { window: 60, max: 5 },
        '/phone-number/verify': { window: 60, max: 10 },
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-in/phone-number': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 5 },
        '/phone-number/request-password-reset': { window: 60, max: 5 },
        '/phone-number/reset-password': { window: 60, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === 'production',
      cookiePrefix: 'allgo',
      defaultCookieAttributes: {
        sameSite: 'lax',
        httpOnly: true,
        path: '/',
      },
      ...(env.BETTER_AUTH_COOKIE_DOMAIN
        ? {
            crossSubDomainCookies: {
              enabled: true,
              domain: env.BETTER_AUTH_COOKIE_DOMAIN,
            },
          }
        : {}),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email') {
          throw new APIError('FORBIDDEN', {
            message: 'Public email/password registration is disabled.',
          });
        }

        const appHeader = ctx.headers?.get('x-app-id');
        const body = ctx.body as { email?: string; phoneNumber?: string } | undefined;

        if (ADMIN_ONLY_PATHS.has(ctx.path)) {
          if (appHeader && appHeader !== APP_IDS.ADMIN) {
            throw new APIError('FORBIDDEN', {
              message: 'This authentication flow is only available in Admin Portal.',
            });
          }

          if (ctx.path === '/sign-in/email') {
            if (!body?.email) {
              throw new APIError('BAD_REQUEST', { message: 'Email is required.' });
            }
            const allowed = await isAuthorizedPlatformAdminEmail(body.email);
            if (!allowed) {
              throw new APIError('FORBIDDEN', {
                message: 'Access is restricted to authorized platform administrators.',
              });
            }
          }

          if (ctx.path === '/sign-in/phone-number') {
            if (!body?.phoneNumber) {
              throw new APIError('BAD_REQUEST', { message: 'Phone number is required.' });
            }
            const allowed = await isAuthorizedPlatformAdminPhone(body.phoneNumber);
            if (!allowed) {
              throw new APIError('FORBIDDEN', {
                message: 'Access is restricted to authorized platform administrators.',
              });
            }
          }

          if (ctx.path === '/phone-number/reset-password') {
            if (!body?.phoneNumber) {
              throw new APIError('BAD_REQUEST', { message: 'Phone number is required.' });
            }
            const allowed = await isAuthorizedPlatformAdminPhone(body.phoneNumber);
            if (!allowed) {
              throw new APIError('BAD_REQUEST', {
                message: 'Invalid or expired verification code.',
              });
            }
          }
        }

        // Prevent Admin Portal OTP verification from auto-provisioning non-admin accounts
        if (
          appHeader === APP_IDS.ADMIN &&
          (ctx.path === '/phone-number/send-otp' || ctx.path === '/phone-number/verify')
        ) {
          if (!body?.phoneNumber) {
            throw new APIError('BAD_REQUEST', { message: 'Phone number is required.' });
          }
          const allowed = await isAuthorizedPlatformAdminPhone(body.phoneNumber);
          if (!allowed) {
            throw new APIError('FORBIDDEN', {
              message:
                'Admin accounts are provisioned by the platform. Access is restricted to authorized administrators.',
            });
          }
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          after: async (createdSession, context) => {
            try {
              const reqHeaders = context?.request?.headers;
              const appId = reqHeaders?.get('x-app-id') || APP_IDS.CUSTOMER;
              const installationId = reqHeaders?.get('x-device-id') || `web-${createdSession.id}`;
              const deviceName = reqHeaders?.get('x-device-name') || 'Browser Session';
              const deviceType = reqHeaders?.get('x-device-type') || 'web';
              const appVersion = reqHeaders?.get('x-app-version') || null;
              const userAgent = createdSession.userAgent || reqHeaders?.get('user-agent') || null;
              const ipAddress =
                createdSession.ipAddress || reqHeaders?.get('x-forwarded-for') || null;

              const [device] = await db
                .insert(userDevices)
                .values({
                  userId: createdSession.userId,
                  installationId,
                  deviceName,
                  deviceType,
                  browser: userAgent ? userAgent.slice(0, 120) : null,
                  appId,
                  appVersion,
                  isTrusted: false,
                  lastActiveAt: new Date(),
                })
                .onConflictDoUpdate({
                  target: [userDevices.userId, userDevices.installationId, userDevices.appId],
                  set: {
                    deviceName,
                    lastActiveAt: new Date(),
                  },
                })
                .returning({ id: userDevices.id });

              if (device) {
                await db
                  .insert(deviceSessions)
                  .values({
                    deviceId: device.id,
                    sessionId: createdSession.id,
                    appId,
                    ipAddress,
                    lastSeenAt: new Date(),
                  })
                  .onConflictDoNothing();

                await db.insert(deviceSecurityEvents).values({
                  userId: createdSession.userId,
                  deviceId: device.id,
                  eventType: 'new_login',
                  ipAddress,
                  userAgent,
                  metadata: JSON.stringify({ appId }),
                });
              }
            } catch (err) {
              console.error('Failed to record device session audit', err);
            }
          },
        },
        delete: {
          before: async (deletedSession) => {
            try {
              await db.insert(deviceSecurityEvents).values({
                userId: deletedSession.userId,
                eventType: 'session_revoked',
                ipAddress: deletedSession.ipAddress ?? null,
                userAgent: deletedSession.userAgent ?? null,
                metadata: JSON.stringify({ sessionId: deletedSession.id }),
              });
            } catch (err) {
              console.error('Failed to record session revocation audit', err);
            }
          },
        },
      },
    },
    plugins: [
      phoneNumber({
        otpLength: OTP_LENGTH,
        expiresIn: OTP_EXPIRY_SECONDS,
        allowedAttempts: OTP_MAX_ATTEMPTS,
        phoneNumberValidator: (phone) => /^\d{10}$/.test(normalizePhoneNumber(phone)),
        sendOTP: async ({ phoneNumber: rawPhone, code }) => {
          const normalized = normalizePhoneNumber(rawPhone);
          if (env.NODE_ENV !== 'production' && normalized === '9876543210') {
            await db
              .update(verification)
              .set({ value: '123456:0' })
              .where(eq(verification.identifier, `phone-number-otp-${normalized}`));
            return;
          }
          await sendOtpSms(normalized, code);
        },
        sendPasswordResetOTP: async ({ phoneNumber: rawPhone, code }) => {
          const normalized = normalizePhoneNumber(rawPhone);
          const allowed = await isAuthorizedPlatformAdminPhone(normalized);
          if (!allowed) {
            return;
          }
          await sendOtpSms(normalized, code);
        },
        signUpOnVerification: {
          getTempEmail: (phone) => generatePlaceholderEmail(normalizePhoneNumber(phone)),
          getTempName: (phone) => normalizePhoneNumber(phone),
        },
      }),
      admin({
        roles: {
          customer: userAc,
          ...Object.fromEntries(ALL_PLATFORM_ROLES.map((role) => [role, adminAc])),
        },
        defaultRole: 'customer',
        adminRoles: [...ALL_PLATFORM_ROLES],
      }),
      organization(),
      bearer(),
    ],
  });
}

export type AuthServer = ReturnType<typeof createAuthServer>;

let authServerInstance: AuthServer | null = null;

export function getAuthServer(): AuthServer {
  if (!authServerInstance) {
    authServerInstance = createAuthServer();
  }
  return authServerInstance;
}
