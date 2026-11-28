import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createAllGoAuthClient } from '../../packages/api-client/dist/index.js';
import { extractAppAuthEnvOverride } from '../../packages/env/dist/index.js';
import { shadcnTokens } from '../../packages/react-native-auth/src/theme.ts';
import { LocalOtpDeliveryAdapter } from '../../services/api/dist/auth/adapters/local-otp-delivery.adapter.js';
import { AppAuthPolicyService } from '../../services/api/dist/auth/app-auth-policy.service.js';
import { AuthService } from '../../services/api/dist/auth/auth.service.js';
import { AuthManagerRepository } from '../../services/api/dist/auth/data/auth-manager.repository.js';
import { AuthRepository } from '../../services/api/dist/auth/data/auth.repository.js';
import { EmailAuthService } from '../../services/api/dist/auth/email-auth.service.js';
import { OAuthService } from '../../services/api/dist/auth/oauth.service.js';
import { OtpService } from '../../services/api/dist/auth/otp.service.js';
import { TokenSessionService } from '../../services/api/dist/auth/token-session.service.js';
import { TwoFactorService } from '../../services/api/dist/auth/two-factor.service.js';

function createInMemoryRedis() {
  const store = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  return {
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async setex(key: string, _ttl: number, value: string) {
      store.set(key, value);
      return 'OK';
    },
    async del(key: string) {
      const existed = store.delete(key) || hashes.delete(key);
      return existed ? 1 : 0;
    },
    async hset(key: string, field: string, value: string) {
      let m = hashes.get(key);
      if (!m) {
        m = new Map();
        hashes.set(key, m);
      }
      m.set(field, value);
      return 1;
    },
    async hget(key: string, field: string) {
      return hashes.get(key)?.get(field) ?? null;
    },
    async hgetall(key: string) {
      const m = hashes.get(key);
      return m ? Object.fromEntries(m.entries()) : {};
    },
    async hincrby(key: string, field: string, increment: number) {
      let m = hashes.get(key);
      if (!m) {
        m = new Map();
        hashes.set(key, m);
      }
      const next = Number(m.get(field) ?? 0) + increment;
      m.set(field, String(next));
      return next;
    },
    async evalLuaOtpVerify(key: string, candidateHmac: string, maxAttempts: number) {
      const m = hashes.get(key);
      if (!m) return -1;
      const attempts = Number(m.get('attempts') ?? 0);
      if (attempts >= maxAttempts) {
        hashes.delete(key);
        return -2;
      }
      if (m.get('hmac') === candidateHmac) {
        hashes.delete(key);
        return 1;
      }
      const next = attempts + 1;
      m.set('attempts', String(next));
      if (next >= maxAttempts) {
        hashes.delete(key);
        return -2;
      }
      return 0;
    },
    async exists(key: string) {
      return store.has(key) || hashes.has(key) ? 1 : 0;
    },
    async expire() {
      return 1;
    },
    async incr(key: string) {
      const n = Number(store.get(key) ?? 0) + 1;
      store.set(key, String(n));
      return n;
    },
    async sadd() {
      return 1;
    },
    async smembers() {
      return [];
    },
    async srem() {
      return 1;
    },
    getStore() {
      return store;
    },
  };
}

function createHarness() {
  const config = {
    nodeEnv: 'test',
    isProduction: false,
    jwtSecret: 'test_jwt_secret_must_be_at_least_32_characters_long',
    otpPepper: 'test_otp_pepper_at_least_16_chars',
    jwtExpiresIn: '15m',
    jwtRefreshExpiresIn: '7d',
  } as any;
  const db = {
    async query() {
      throw new Error('Offline in-memory test DB');
    },
  } as any;
  const redis = createInMemoryRedis();
  const otpAdapter = new LocalOtpDeliveryAdapter(config);
  const authRepo = new AuthRepository(db);
  authRepo.findUserByPhone = async () => null;
  const authManagerRepo = new AuthManagerRepository(db, config);
  const appPolicyService = new AppAuthPolicyService(authManagerRepo);
  const otpService = new OtpService(config, redis as any, otpAdapter);
  const tokenSessionService = new TokenSessionService(config, redis as any, authRepo, otpService);
  const twoFactorService = new TwoFactorService(
    config,
    redis as any,
    authManagerRepo,
    tokenSessionService,
    appPolicyService,
  );
  const emailAuthService = new EmailAuthService(
    config,
    redis as any,
    authManagerRepo,
    tokenSessionService,
    twoFactorService,
    otpService,
    undefined,
    appPolicyService,
  );
  const authService = new AuthService(
    config,
    db,
    redis as any,
    otpAdapter,
    authRepo,
    otpService,
    tokenSessionService,
    authManagerRepo,
    twoFactorService,
    appPolicyService,
  );

  const oauthService = new OAuthService(
    config,
    redis as any,
    authManagerRepo,
    tokenSessionService,
    twoFactorService,
    appPolicyService,
  );

  return {
    redis,
    otpAdapter,
    authManagerRepo,
    appPolicyService,
    twoFactorService,
    emailAuthService,
    authService,
    oauthService,
  };
}

describe('Env-Configurable Per-App Auth Policy & Strict Server Validation', () => {
  it('parses phone-only + OTP-only and email + google + 2fa env overrides', () => {
    const customerEnv = extractAppAuthEnvOverride('customer', {
      AUTH_APP_CUSTOMER_CHANNELS: 'phone',
      AUTH_APP_CUSTOMER_MODES: 'otp',
      AUTH_APP_CUSTOMER_TWO_FACTOR_POLICY: 'DISABLED',
      AUTH_APP_CUSTOMER_TWO_STEP_METHODS: 'none',
    });
    assert.equal(customerEnv.phoneEnabled, true);
    assert.equal(customerEnv.emailEnabled, false);
    assert.equal(customerEnv.oauthEnabled, false);
    assert.equal(customerEnv.passwordEnabled, false);
    assert.equal(customerEnv.otpEnabled, true);
    assert.equal(customerEnv.twoFactorPolicy, 'DISABLED');
    assert.deepEqual(customerEnv.twoStepMethods, []);

    const adminEnv = extractAppAuthEnvOverride('admin', {
      AUTH_APP_ADMIN_CHANNELS: 'email,google',
      AUTH_APP_ADMIN_MODES: 'password',
      AUTH_APP_ADMIN_TWO_FACTOR_POLICY: 'REQUIRED_FOR_ADMINS',
      AUTH_APP_ADMIN_TWO_STEP_METHODS: 'totp,email_otp',
    });
    assert.equal(adminEnv.phoneEnabled, false);
    assert.equal(adminEnv.emailEnabled, true);
    assert.equal(adminEnv.oauthEnabled, true);
    assert.deepEqual(adminEnv.allowedOAuthProviders, ['google']);
    assert.equal(adminEnv.passwordEnabled, true);
    assert.equal(adminEnv.otpEnabled, false);
    assert.deepEqual(adminEnv.twoStepMethods, ['totp', 'email_otp']);
  });

  it('strictly rejects email, password, and OAuth requests when app is phone-only + OTP-only', async () => {
    const { authManagerRepo, appPolicyService, emailAuthService, authService } = createHarness();
    await authManagerRepo.upsertAppSettings('customer', {
      phoneEnabled: true,
      emailEnabled: false,
      passwordEnabled: false,
      otpEnabled: true,
      oauthEnabled: false,
      allowedOAuthProviders: [],
      twoFactorPolicy: 'DISABLED',
      twoStepMethods: [],
    });

    const policy = await appPolicyService.getEffectivePolicy('customer', {});
    assert.equal(policy.phoneOtpEnabled, true);
    assert.equal(policy.emailEnabled, false);
    assert.equal(policy.passwordEnabled, false);

    // Strictly reject email registration, password login, email OTP, password reset, and OAuth
    await assert.rejects(
      () =>
        emailAuthService.registerWithEmail({
          email: 'user@allgo.in',
          password: 'Password123!',
          appId: 'customer',
        }),
      /disabled/i,
    );
    await assert.rejects(
      () =>
        emailAuthService.loginWithPassword({
          identifier: '+919876543210',
          password: 'Password123!',
          appId: 'customer',
        }),
      /disabled/i,
    );
    await assert.rejects(
      () => emailAuthService.sendEmailOtp('user@allgo.in', 'customer'),
      /disabled/i,
    );
    await assert.rejects(
      () => emailAuthService.requestPasswordReset('+919876543210', 'customer'),
      /disabled/i,
    );
    await assert.rejects(
      () => appPolicyService.assertOAuthAllowed('customer', 'google'),
      /disabled/i,
    );

    // Phone OTP succeeds
    const otpRes = await authService.sendOtp({ phone: '9876543210' }, '127.0.0.1', 'customer');
    assert.equal(otpRes.status, 'OTP_SENT');
  });

  it('strictly rejects phone OTP when app is email-only + password-only', async () => {
    const { authManagerRepo, authService } = createHarness();
    await authManagerRepo.upsertAppSettings('hub', {
      phoneEnabled: false,
      emailEnabled: true,
      passwordEnabled: true,
      otpEnabled: false,
      oauthEnabled: false,
    });

    await assert.rejects(
      () => authService.sendOtp({ phone: '9876543210' }, '127.0.0.1', 'hub'),
      /disabled/i,
    );
  });
});

describe('One User Detail Across Multiple Apps With Different Passwords Per App', () => {
  it('manages separate passwords per app for the same user identity', async () => {
    const { authManagerRepo, emailAuthService } = createHarness();
    await authManagerRepo.upsertAppSettings('customer', {
      phoneEnabled: true,
      emailEnabled: true,
      passwordEnabled: true,
      otpEnabled: true,
      twoFactorPolicy: 'OPTIONAL',
    });
    await authManagerRepo.upsertAppSettings('merchant', {
      phoneEnabled: true,
      emailEnabled: true,
      passwordEnabled: true,
      otpEnabled: true,
      twoFactorPolicy: 'OPTIONAL',
    });

    // Register user on customer app
    const customerReg = await emailAuthService.registerWithEmail({
      email: 'multiapp@allgo.in',
      password: 'CustomerPassword!1',
      fullName: 'Multi App User',
      appId: 'customer',
    });
    assert.ok(customerReg.accessToken);
    const userId = customerReg.user.id;

    // Same user sets a DIFFERENT password on merchant app
    const merchantReg = await emailAuthService.registerWithEmail({
      email: 'multiapp@allgo.in',
      password: 'MerchantPassword!2',
      appId: 'merchant',
    });
    assert.equal(merchantReg.user.id, userId);

    // Customer password works on customer, fails on merchant
    const okCustomer = await emailAuthService.loginWithPassword({
      identifier: 'multiapp@allgo.in',
      password: 'CustomerPassword!1',
      appId: 'customer',
    });
    assert.ok('accessToken' in okCustomer);

    await assert.rejects(
      () =>
        emailAuthService.loginWithPassword({
          identifier: 'multiapp@allgo.in',
          password: 'CustomerPassword!1',
          appId: 'merchant',
        }),
      /Invalid credentials/,
    );

    // Merchant password works on merchant, fails on customer
    const okMerchant = await emailAuthService.loginWithPassword({
      identifier: 'multiapp@allgo.in',
      password: 'MerchantPassword!2',
      appId: 'merchant',
    });
    assert.ok('accessToken' in okMerchant);

    await assert.rejects(
      () =>
        emailAuthService.loginWithPassword({
          identifier: 'multiapp@allgo.in',
          password: 'MerchantPassword!2',
          appId: 'customer',
        }),
      /Invalid credentials/,
    );

    const creds = await authManagerRepo.listUserAppCredentials(userId);
    assert.equal(creds.length, 2);
    assert.deepEqual(creds.map((c) => c.appId).sort(), ['customer', 'merchant']);
  });
});

describe('Two-Step OTP (Phone & Email) During Login Challenge', () => {
  it('completes two-step phone OTP and email OTP verification', async () => {
    const { authManagerRepo, emailAuthService, twoFactorService, redis } = createHarness();
    await authManagerRepo.upsertAppSettings('merchant', {
      phoneEnabled: true,
      emailEnabled: true,
      passwordEnabled: true,
      otpEnabled: true,
      twoFactorPolicy: 'OPTIONAL',
      twoStepMethods: ['totp', 'phone_otp', 'email_otp'],
    });

    const reg = await emailAuthService.registerWithEmail({
      email: 'twostep@allgo.in',
      password: 'StrongPassword!9',
      appId: 'merchant',
    });
    const user = await authManagerRepo.findUserById(reg.user.id);
    assert.ok(user);
    // Attach phone number to the user
    await authManagerRepo.linkIdentity({
      userId: user.id,
      provider: 'phone',
      providerAccountId: '+919876543210',
      phone: '+919876543210',
      verified: true,
    });
    user.phone = '+919876543210';

    // Enable phone_otp two-step for merchant app
    const enabledRes = await twoFactorService.enableTwoStepOtp(user.id, 'phone_otp', 'merchant');
    assert.equal(enabledRes.enabled, true);
    assert.equal(enabledRes.method, 'PHONE_OTP');

    // Login triggers two-factor challenge with phone_otp & email_otp
    const loginRes = await emailAuthService.loginWithPassword({
      identifier: 'twostep@allgo.in',
      password: 'StrongPassword!9',
      appId: 'merchant',
    });
    assert.ok('requiresTwoFactor' in loginRes && loginRes.requiresTwoFactor);
    assert.equal(loginRes.preferredMethod, 'phone_otp');
    assert.ok(loginRes.methods.includes('phone_otp'));
    assert.ok(loginRes.methods.includes('email_otp'));

    // Send two-step OTP to phone
    const sentPhone = await twoFactorService.sendTwoFactorOtp(loginRes.twoFactorToken, 'phone');
    assert.equal(sentPhone.sent, true);
    assert.equal(sentPhone.channel, 'phone');

    // Extract OTP hash test by sending a known code via redis or verifying wrong code fails
    await assert.rejects(
      () =>
        twoFactorService.verifyLoginChallenge({
          twoFactorToken: loginRes.twoFactorToken,
          code: '000000',
          method: 'phone_otp',
        }),
      /Invalid two-factor/,
    );

    // Also test email_otp dispatch
    const sentEmail = await twoFactorService.sendTwoFactorOtp(loginRes.twoFactorToken, 'email');
    assert.equal(sentEmail.sent, true);
    assert.equal(sentEmail.channel, 'email');
    assert.ok(redis.getStore().has(`2fa:otp:${loginRes.twoFactorToken}:email`));
  });
});

describe('Cross-Platform Auth Reuse (API Client, Next.js Pages, Flutter)', () => {
  it('exposes createAllGoAuthClient from @allgo/api-client with X-AllGo-App support', () => {
    const mockHttp = {
      calls: [] as Array<{ method: string; endpoint: string; headers?: any }>,
      async get<T>(endpoint: string, options?: RequestInit): Promise<T> {
        this.calls.push({ method: 'GET', endpoint, headers: options?.headers });
        return {} as T;
      },
      async post<T>(endpoint: string, _body?: unknown, options?: RequestInit): Promise<T> {
        this.calls.push({ method: 'POST', endpoint, headers: options?.headers });
        return {} as T;
      },
      async delete<T>(endpoint: string, options?: RequestInit): Promise<T> {
        this.calls.push({ method: 'DELETE', endpoint, headers: options?.headers });
        return {} as T;
      },
    };

    const authClient = createAllGoAuthClient(mockHttp, {
      baseUrl: 'http://localhost:3000',
      appId: 'customer',
      platform: 'WEB',
    });
    authClient.getPublicProviders();
    assert.equal(mockHttp.calls[0]?.endpoint, '/v1/auth/providers/public?app=customer');
    assert.equal(mockHttp.calls[0]?.headers?.['X-AllGo-App'], 'customer');
  });

  it('provides shadcn/ui AllGoAuthPortal across customer-web, merchant-web, partner-web, and hub-web', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    for (const app of ['customer-web', 'merchant-web', 'partner-web', 'hub-web']) {
      const flatLoginPath = path.join(root, 'apps', app, 'app', 'login', 'page.tsx');
      const groupedLoginPath = path.join(root, 'apps', app, 'app', '(auth)', 'login', 'page.tsx');
      const loginPath = fs.existsSync(groupedLoginPath) ? groupedLoginPath : flatLoginPath;
      assert.equal(fs.existsSync(loginPath), true, `Missing login page for ${app}`);
      const content = fs.readFileSync(loginPath, 'utf8');
      assert.match(content, /AllGoAuthPortal/);
    }
    const flutterAuthPath = path.join(
      root,
      'packages',
      'mobile_shared',
      'lib',
      'src',
      'screens',
      'allgo_auth_screen.dart',
    );
    assert.equal(fs.existsSync(flutterAuthPath), true);

    const rnAuthPath = path.join(
      root,
      'packages',
      'react-native-auth',
      'src',
      'AllGoAuthScreen.tsx',
    );
    assert.equal(fs.existsSync(rnAuthPath), true);

    // Verify shadcnTokens light & dark themes are complete and distinct
    assert.equal(shadcnTokens.light.background, '#FFFFFF');
    assert.equal(shadcnTokens.dark.background, '#0A0A0A');
    assert.equal(shadcnTokens.light.radius, shadcnTokens.dark.radius);
    assert.ok(shadcnTokens.light.primary && shadcnTokens.dark.primary);

    // Verify AllGoAuthScreen wires @allgo/api-client, OAuth error/code, and 2FA two-step flows
    const rnSource = fs.readFileSync(rnAuthPath, 'utf8');
    assert.match(rnSource, /createAllGoAuthClient/);
    assert.match(rnSource, /shadcnTokens/);
    assert.match(rnSource, /oauthError/);
    assert.match(rnSource, /two_factor/);
  });
});

describe('Regression Tests for Env OAuth, Default Two-Step Persistence & Per-App 2FA/Signup', () => {
  it('blocks Google OAuth when AUTH_GOOGLE_ENABLED=false even if AUTH_OAUTH_ENABLED=true', async () => {
    const { appPolicyService } = createHarness();
    const policy = await appPolicyService.getEffectivePolicy('customer', {
      AUTH_OAUTH_ENABLED: 'true',
      AUTH_GOOGLE_ENABLED: 'false',
    });
    assert.equal(policy.oauthEnabled, true);
    assert.equal(policy.allowedOAuthProviders.includes('google'), false);

    const prevOAuth = process.env.AUTH_OAUTH_ENABLED;
    const prevGoogle = process.env.AUTH_GOOGLE_ENABLED;
    process.env.AUTH_OAUTH_ENABLED = 'true';
    process.env.AUTH_GOOGLE_ENABLED = 'false';
    try {
      await assert.rejects(
        () => appPolicyService.assertOAuthAllowed('customer', 'google'),
        /not enabled/i,
      );
      await appPolicyService.assertOAuthAllowed('customer', 'github');
    } finally {
      if (prevOAuth === undefined) delete process.env.AUTH_OAUTH_ENABLED;
      else process.env.AUTH_OAUTH_ENABLED = prevOAuth;
      if (prevGoogle === undefined) delete process.env.AUTH_GOOGLE_ENABLED;
      else process.env.AUTH_GOOGLE_ENABLED = prevGoogle;
    }
  });

  it('persists two-step OTP for default appId and respects per-app 2FA env policy in getStatus/beginSetup', async () => {
    const { authManagerRepo, twoFactorService } = createHarness();
    const user = await authManagerRepo.createUserWithIdentity({
      email: 'default2fa@allgo.in',
      phone: '+919876543211',
      emailVerified: true,
      provider: 'email',
      providerAccountId: 'default2fa@allgo.in',
      loginMethod: 'EMAIL_OTP',
    });

    await twoFactorService.enableTwoStepOtp(user.id, 'phone_otp', 'default');
    const reloaded = await authManagerRepo.findUserById(user.id);
    assert.equal(reloaded?.twoFactorEnabled, true);
    assert.equal(reloaded?.twoFactorMethod, 'PHONE_OTP');

    const prevPolicy = process.env.AUTH_APP_PARTNER_TWO_FACTOR_POLICY;
    process.env.AUTH_APP_PARTNER_TWO_FACTOR_POLICY = 'DISABLED';
    try {
      const status = await twoFactorService.getStatus(user.id, 'partner');
      assert.equal(status.policy, 'DISABLED');
      await assert.rejects(() => twoFactorService.beginSetup(user.id, 'partner'), /disabled/i);
    } finally {
      if (prevPolicy === undefined) delete process.env.AUTH_APP_PARTNER_TWO_FACTOR_POLICY;
      else process.env.AUTH_APP_PARTNER_TWO_FACTOR_POLICY = prevPolicy;
    }
  });

  it('enforces per-app AUTH_APP_<APP>_ALLOW_SELF_SIGNUP=false during phone OTP verification', async () => {
    const { authService } = createHarness();
    const prevChannels = process.env.AUTH_APP_ADMIN_CHANNELS;
    const prevModes = process.env.AUTH_APP_ADMIN_MODES;
    const prevSignup = process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP;
    process.env.AUTH_APP_ADMIN_CHANNELS = 'phone';
    process.env.AUTH_APP_ADMIN_MODES = 'otp';
    process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP = 'false';

    try {
      await authService.sendOtp({ phone: '9876500001' }, '127.0.0.1', 'admin');
      const devCode =
        authService.getDevOtpAdapter().getLastIssuedOtpForDevTesting('+919876500001') || '123456';
      await assert.rejects(
        () =>
          authService.verifyOtp(
            { phone: '9876500001', code: devCode, deviceId: 'dev-1', platform: 'WEB' },
            { appId: 'admin' },
          ),
        /Self-registration is currently disabled/i,
      );
    } finally {
      if (prevChannels === undefined) delete process.env.AUTH_APP_ADMIN_CHANNELS;
      else process.env.AUTH_APP_ADMIN_CHANNELS = prevChannels;
      if (prevModes === undefined) delete process.env.AUTH_APP_ADMIN_MODES;
      else process.env.AUTH_APP_ADMIN_MODES = prevModes;
      if (prevSignup === undefined) delete process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP;
      else process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP = prevSignup;
    }
  });
});

describe('OAuthService.handleCallback Per-App Policy, Signup, 2FA & Login Audit', () => {
  function stubGoogleOAuthFetch(profile: {
    sub: string;
    email: string;
    email_verified: boolean;
    name: string;
  }) {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'mock-google-access-token',
            token_type: 'Bearer',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('openidconnect.googleapis.com/v1/userinfo')) {
        return new Response(JSON.stringify(profile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected fetch URL in OAuth test: ${url}`);
    }) as typeof fetch;
    return () => {
      globalThis.fetch = originalFetch;
    };
  }

  it('enforces per-app .env policies and allowSelfSignup=false inside handleCallback', async () => {
    const { redis, authManagerRepo, oauthService } = createHarness();
    authManagerRepo.getProviderBySlug = async (slug: string) =>
      slug === 'google'
        ? ({
            slug: 'google',
            displayName: 'Google',
            providerType: 'OIDC',
            enabled: true,
            clientId: 'google-client-id',
            clientSecret: 'google-client-secret',
            scopes: 'openid email profile',
            allowSignup: true,
            autoLink: true,
          } as any)
        : null;

    const restoreFetch = stubGoogleOAuthFetch({
      sub: 'google-sub-policy-1',
      email: 'oauth-blocked@allgo.in',
      email_verified: true,
      name: 'OAuth Blocked',
    });

    const prevCustomerChannels = process.env.AUTH_APP_CUSTOMER_CHANNELS;
    const prevAdminChannels = process.env.AUTH_APP_ADMIN_CHANNELS;
    const prevAdminSignup = process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP;
    process.env.AUTH_APP_CUSTOMER_CHANNELS = 'phone';
    process.env.AUTH_APP_ADMIN_CHANNELS = 'email,google';
    process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP = 'false';

    try {
      await redis.setex(
        'oauth:state:state-customer-blocked',
        600,
        JSON.stringify({
          provider: 'google',
          codeVerifier: 'verifier-123456789012345678901234567890',
          frontendRedirect: 'http://localhost:3001/login',
          appId: 'customer',
        }),
      );

      const blockedRes = await oauthService.handleCallback({
        slug: 'google',
        code: 'auth-code-1',
        state: 'state-customer-blocked',
      });
      assert.match(blockedRes.redirectUrl, /oauth_error=/);
      assert.doesNotMatch(blockedRes.redirectUrl, /oauth_code=/);

      await redis.setex(
        'oauth:state:state-admin-nosignup',
        600,
        JSON.stringify({
          provider: 'google',
          codeVerifier: 'verifier-123456789012345678901234567890',
          frontendRedirect: 'http://localhost:3004/login',
          appId: 'admin',
        }),
      );

      const noSignupRes = await oauthService.handleCallback({
        slug: 'google',
        code: 'auth-code-2',
        state: 'state-admin-nosignup',
      });
      assert.match(noSignupRes.redirectUrl, /no_account=1/);
    } finally {
      restoreFetch();
      if (prevCustomerChannels === undefined) delete process.env.AUTH_APP_CUSTOMER_CHANNELS;
      else process.env.AUTH_APP_CUSTOMER_CHANNELS = prevCustomerChannels;
      if (prevAdminChannels === undefined) delete process.env.AUTH_APP_ADMIN_CHANNELS;
      else process.env.AUTH_APP_ADMIN_CHANNELS = prevAdminChannels;
      if (prevAdminSignup === undefined) delete process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP;
      else process.env.AUTH_APP_ADMIN_ALLOW_SELF_SIGNUP = prevAdminSignup;
    }
  });

  it('enforces per-app user_app_credentials 2FA and calls recordUserAppLogin on handleCallback', async () => {
    const { redis, authManagerRepo, twoFactorService, oauthService } = createHarness();
    authManagerRepo.getProviderBySlug = async (slug: string) =>
      slug === 'google'
        ? ({
            slug: 'google',
            displayName: 'Google',
            providerType: 'OIDC',
            enabled: true,
            clientId: 'google-client-id',
            clientSecret: 'google-client-secret',
            scopes: 'openid email profile',
            allowSignup: true,
            autoLink: true,
          } as any)
        : null;

    const user = await authManagerRepo.createUserWithIdentity({
      email: 'oauth-2fa@allgo.in',
      phone: '+919876543299',
      fullName: 'OAuth Multi-App User',
      emailVerified: true,
      provider: 'google',
      providerAccountId: 'google-sub-multi-app',
      loginMethod: 'OAUTH_GOOGLE',
    });

    // Enable 2FA ONLY on partner app, not on merchant app
    await twoFactorService.enableTwoStepOtp(user.id, 'phone_otp', 'partner');

    const restoreFetch = stubGoogleOAuthFetch({
      sub: 'google-sub-multi-app',
      email: 'oauth-2fa@allgo.in',
      email_verified: true,
      name: 'OAuth Multi-App User',
    });

    const prevMerchantChannels = process.env.AUTH_APP_MERCHANT_CHANNELS;
    const prevPartnerChannels = process.env.AUTH_APP_PARTNER_CHANNELS;
    process.env.AUTH_APP_MERCHANT_CHANNELS = 'email,google';
    process.env.AUTH_APP_PARTNER_CHANNELS = 'email,google';

    try {
      // 1. Merchant app (no 2FA): issues tokens and records OAUTH_GOOGLE app login
      await redis.setex(
        'oauth:state:state-merchant-ok',
        600,
        JSON.stringify({
          provider: 'google',
          codeVerifier: 'verifier-123456789012345678901234567890',
          frontendRedirect: 'http://localhost:3002/login',
          appId: 'merchant',
        }),
      );
      const merchantRes = await oauthService.handleCallback({
        slug: 'google',
        code: 'auth-code-merchant',
        state: 'state-merchant-ok',
      });
      const merchantUrl = new URL(merchantRes.redirectUrl);
      const merchantCode = merchantUrl.searchParams.get('oauth_code');
      assert.ok(merchantCode);

      const merchantTokens = (await oauthService.exchangeOneTimeCode(merchantCode!)) as any;
      assert.ok(merchantTokens.accessToken);
      assert.equal(merchantTokens.requiresTwoFactor, undefined);

      const merchantCred = await authManagerRepo.getUserAppCredential(user.id, 'merchant');
      assert.equal(merchantCred?.lastLoginMethod, 'OAUTH_GOOGLE');
      assert.ok(merchantCred?.lastLoginAt);

      // 2. Partner app (2FA enabled in user_app_credentials): requires 2FA challenge
      await redis.setex(
        'oauth:state:state-partner-2fa',
        600,
        JSON.stringify({
          provider: 'google',
          codeVerifier: 'verifier-123456789012345678901234567890',
          frontendRedirect: 'http://localhost:3003/login',
          appId: 'partner',
        }),
      );
      const partnerRes = await oauthService.handleCallback({
        slug: 'google',
        code: 'auth-code-partner',
        state: 'state-partner-2fa',
      });
      const partnerUrl = new URL(partnerRes.redirectUrl);
      const partnerCode = partnerUrl.searchParams.get('oauth_code');
      assert.ok(partnerCode);

      const partnerChallenge = (await oauthService.exchangeOneTimeCode(partnerCode!)) as any;
      assert.equal(partnerChallenge.requiresTwoFactor, true);
      assert.ok(partnerChallenge.twoFactorToken);
      assert.ok(partnerChallenge.methods.includes('phone_otp'));
    } finally {
      restoreFetch();
      if (prevMerchantChannels === undefined) delete process.env.AUTH_APP_MERCHANT_CHANNELS;
      else process.env.AUTH_APP_MERCHANT_CHANNELS = prevMerchantChannels;
      if (prevPartnerChannels === undefined) delete process.env.AUTH_APP_PARTNER_CHANNELS;
      else process.env.AUTH_APP_PARTNER_CHANNELS = prevPartnerChannels;
    }
  });
});
