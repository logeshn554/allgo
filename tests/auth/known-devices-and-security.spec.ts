import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const {
  HttpException,
  UnauthorizedException,
} = require('../../services/api/node_modules/@nestjs/common');

import { LocalOtpDeliveryAdapter } from '../../services/api/dist/auth/adapters/local-otp-delivery.adapter.js';
import { AuthService } from '../../services/api/dist/auth/auth.service.js';
import { AuthManagerRepository } from '../../services/api/dist/auth/data/auth-manager.repository.js';
import { AuthRepository } from '../../services/api/dist/auth/data/auth.repository.js';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  extractSessionTokenFromRequest,
  getSessionCookieName,
} from '../../services/api/dist/auth/device-utils.js';
import { AuthRateLimitGuard } from '../../services/api/dist/auth/guards/auth-rate-limit.guard.js';
import { OtpService } from '../../services/api/dist/auth/otp.service.js';
import { TokenSessionService } from '../../services/api/dist/auth/token-session.service.js';
import { JwtAuthGuard } from '../../services/api/dist/common/guards/jwt-auth.guard.js';

function createInMemoryRedis() {
  const store = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async setex(key: string, _ttl: number, value: string) {
      store.set(key, value);
      return 'OK';
    },
    async del(key: string) {
      const existed = store.delete(key) || sets.delete(key);
      return existed ? 1 : 0;
    },
    async sadd(key: string, ...members: string[]) {
      let s = sets.get(key);
      if (!s) {
        s = new Set();
        sets.set(key, s);
      }
      let added = 0;
      for (const m of members) {
        if (!s.has(m)) {
          s.add(m);
          added++;
        }
      }
      return added;
    },
    async srem(key: string, ...members: string[]) {
      const s = sets.get(key);
      if (!s) return 0;
      let removed = 0;
      for (const m of members) {
        if (s.delete(m)) removed++;
      }
      return removed;
    },
    async smembers(key: string) {
      const s = sets.get(key);
      return s ? Array.from(s) : [];
    },
    async expire(_key: string, _ttl: number) {
      return 1;
    },
  };
}

function createOfflineDb() {
  return {
    async query() {
      throw new Error('DB offline in unit test');
    },
  };
}

function createMockContext(request: any) {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ setHeader: () => {} }),
    }),
  } as any;
}

describe('Known Devices, CSRF, Per-App Cookies & Rate Limiting', () => {
  it('detects new vs known devices, records security events, and manages trust/revoke-others', async () => {
    const config: any = {
      jwtSecret: 'test-secret-key-min-32-chars-long-1234',
      jwtExpiresIn: '15m',
      jwtRefreshExpiresIn: '7d',
      otpPepper: 'test-pepper-min-16-chars',
      nodeEnv: 'test',
    };
    const redis = createInMemoryRedis();
    const db = createOfflineDb();
    const authRepo = new AuthRepository(db as any);
    const authManagerRepo = new AuthManagerRepository(db as any, config);
    const otpService = new OtpService(config, redis as any, new LocalOtpDeliveryAdapter(config));
    const tokenSessionService = new TokenSessionService(
      config,
      redis as any,
      authRepo,
      otpService,
      authManagerRepo,
    );
    const authService = new AuthService(
      config,
      db as any,
      redis as any,
      new LocalOtpDeliveryAdapter(config),
      authRepo,
      otpService,
      tokenSessionService,
      authManagerRepo,
    );

    const user = {
      id: 'user-known-1',
      phone: '+919876543210',
      email: 'known@allgo.in',
      status: 'ACTIVE',
      roles: ['CUSTOMER'],
      defaultLanguage: 'en',
    };

    // First login from device-A -> isNewDevice = true
    const s1 = await authService.issueWebSession(user, {
      deviceId: 'web_device_a',
      appId: 'customer',
      platform: 'WEB',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0 Chrome/120.0.0.0 Macintosh',
      loginMethod: 'PHONE_OTP',
      trustDevice: false,
    });
    assert.equal(s1.deviceStatus?.isNewDevice, true);
    assert.equal(s1.deviceStatus?.isTrusted, false);

    // Second login from same device-A -> isNewDevice = false
    const s1Again = await authService.issueWebSession(user, {
      deviceId: 'web_device_a',
      appId: 'customer',
      platform: 'WEB',
      ipAddress: '10.0.0.1',
      userAgent: 'Mozilla/5.0 Chrome/120.0.0.0 Macintosh',
      loginMethod: 'PHONE_OTP',
    });
    assert.equal(s1Again.deviceStatus?.isNewDevice, false);

    // Login from device-B with trustDevice = true
    const s2 = await authService.issueWebSession(user, {
      deviceId: 'web_device_b',
      appId: 'customer',
      platform: 'WEB',
      ipAddress: '10.0.0.2',
      userAgent: 'Mozilla/5.0 Safari/605.1.15 iPhone',
      loginMethod: 'PASSWORD',
      trustDevice: true,
    });
    assert.equal(s2.deviceStatus?.isNewDevice, true);
    assert.equal(s2.deviceStatus?.isTrusted, true);

    // Trust device-A explicitly
    const trustRes = await authService.setDeviceTrust(user.id, 'web_device_a', true);
    assert.equal(trustRes.isTrusted, true);

    const devices = await authService.listSessions(user.id);
    assert.equal(devices.length, 2);
    assert.equal(
      devices.every((d: any) => d.isTrusted === true),
      true,
    );

    // Security events recorded
    const events = await authService.listSecurityEvents(user.id);
    assert.equal(events.length >= 3, true);
    assert.equal(
      events.some((e: any) => e.eventType === 'NEW_DEVICE_LOGIN'),
      true,
    );
    assert.equal(
      events.some((e: any) => e.eventType === 'DEVICE_TRUSTED'),
      true,
    );

    // Revoke all other devices except device-A
    const revokeOthers = await authService.revokeOtherSessions(user.id, 'web_device_a');
    assert.equal(revokeOthers.revokedCount, 1);

    const remaining = await authService.listSessions(user.id);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].deviceId, 'web_device_a');
  });

  it('enforces CSRF double-submit on cookie-authenticated mutations and extracts per-app cookies', async () => {
    const config: any = {
      jwtSecret: 'test-secret-key-min-32-chars-long-1234',
      jwtExpiresIn: '15m',
      jwtRefreshExpiresIn: '7d',
      otpPepper: 'test-pepper-min-16-chars',
      nodeEnv: 'test',
    };
    const redis = createInMemoryRedis();
    const db = createOfflineDb();
    const authRepo = new AuthRepository(db as any);
    const authManagerRepo = new AuthManagerRepository(db as any, config);
    const otpService = new OtpService(config, redis as any, new LocalOtpDeliveryAdapter(config));
    const tokenSessionService = new TokenSessionService(
      config,
      redis as any,
      authRepo,
      otpService,
      authManagerRepo,
    );
    const guard = new JwtAuthGuard(config, redis as any, db as any);

    assert.equal(getSessionCookieName('customer'), 'allgo_session_customer');
    assert.equal(getSessionCookieName('admin'), 'allgo_admin_token');

    const session = await tokenSessionService.createWebSession(
      {
        id: 'user-csrf-1',
        phone: '+919876543211',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
      },
      {
        deviceId: 'web_csrf_dev',
        appId: 'customer',
        platform: 'WEB',
        loginMethod: 'PHONE_OTP',
      },
    );

    const cookieHeader = `${getSessionCookieName('customer')}=${session.sessionToken}; ${CSRF_COOKIE_NAME}=csrf-secret-123`;
    assert.equal(
      extractSessionTokenFromRequest({
        headers: { cookie: cookieHeader, 'x-allgo-app': 'customer' },
      }),
      session.sessionToken,
    );

    // GET succeeds without CSRF header
    const getReq: any = {
      method: 'GET',
      headers: { cookie: cookieHeader, 'x-allgo-app': 'customer' },
    };
    assert.equal(await guard.canActivate(createMockContext(getReq)), true);

    // POST without CSRF header fails
    const postMissingCsrf: any = {
      method: 'POST',
      headers: { cookie: cookieHeader, 'x-allgo-app': 'customer' },
    };
    await assert.rejects(
      () => guard.canActivate(createMockContext(postMissingCsrf)),
      UnauthorizedException,
    );

    // POST with mismatched CSRF header fails
    const postWrongCsrf: any = {
      method: 'POST',
      headers: {
        cookie: cookieHeader,
        'x-allgo-app': 'customer',
        [CSRF_HEADER_NAME]: 'wrong-token',
      },
    };
    await assert.rejects(
      () => guard.canActivate(createMockContext(postWrongCsrf)),
      UnauthorizedException,
    );

    // POST with matching CSRF header succeeds
    const postValidCsrf: any = {
      method: 'POST',
      headers: {
        cookie: cookieHeader,
        'x-allgo-app': 'customer',
        [CSRF_HEADER_NAME]: 'csrf-secret-123',
      },
    };
    assert.equal(await guard.canActivate(createMockContext(postValidCsrf)), true);

    // Cross-app isolation: logging into admin does not authenticate customer requests
    const adminSession = await tokenSessionService.createWebSession(
      {
        id: 'admin-isolated-1',
        phone: '+919876543299',
        status: 'ACTIVE',
        roles: ['ADMIN'],
      },
      {
        deviceId: 'web_admin_dev',
        appId: 'admin',
        platform: 'WEB',
        loginMethod: 'PASSWORD',
      },
    );
    const adminOnlyCookie = `${getSessionCookieName('admin')}=${adminSession.sessionToken}`;
    assert.equal(
      extractSessionTokenFromRequest({
        headers: { cookie: adminOnlyCookie, 'x-allgo-app': 'admin' },
      }),
      adminSession.sessionToken,
    );
    assert.equal(
      extractSessionTokenFromRequest({
        headers: { cookie: adminOnlyCookie, 'x-allgo-app': 'customer' },
      }),
      null,
    );
  });

  it('rate limits excessive auth attempts with 429 Too Many Requests', async () => {
    const redis = createInMemoryRedis();
    const rateLimiter = new AuthRateLimitGuard(redis as any);
    const req = {
      route: { path: '/v1/auth/password/login' },
      headers: {},
      socket: { remoteAddress: '192.0.2.10' },
      body: { identifier: 'victim@allgo.in' },
    };

    for (let i = 0; i < 12; i++) {
      assert.equal(await rateLimiter.canActivate(createMockContext(req)), true);
    }

    await assert.rejects(
      () => rateLimiter.canActivate(createMockContext(req)),
      (err: any) => err instanceof HttpException && err.getStatus() === 429,
    );
  });
});
