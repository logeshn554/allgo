import { z } from 'zod';

const csvToArray = (value: string | undefined): string[] => {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_NAME: z.string().min(1).default('AllGo'),
    PORT: z.coerce.number().int().positive().default(3000),
    SWAGGER_ENABLED: z
      .string()
      .optional()
      .transform((v) => v === 'true'),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(5),
    REDIS_URL: z.string().optional().default(''),

    BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
    BETTER_AUTH_URL: z.string().url('BETTER_AUTH_URL must be a valid URL'),
    BETTER_AUTH_COOKIE_DOMAIN: z.string().optional().default(''),
    BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional().default(''),

    CORS_ORIGINS: z.string().optional().default(''),

    ADMIN_APP_URL: z.string().optional().default('http://localhost:3100'),
    CUSTOMER_APP_URL: z.string().optional().default('http://localhost:3101'),
    MERCHANT_APP_URL: z.string().optional().default('http://localhost:3102'),
    DRIVER_APP_URL: z.string().optional().default('http://localhost:3103'),

    SMS_PROVIDER: z.enum(['console', 'twilio']).default('console'),
    TWILIO_ACCOUNT_SID: z.string().optional().default(''),
    TWILIO_AUTH_TOKEN: z.string().optional().default(''),
    TWILIO_FROM_NUMBER: z.string().optional().default(''),
    TWILIO_MESSAGING_SERVICE_SID: z.string().optional().default(''),

    EMAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_SECURE: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().optional().default('no-reply@allgo.local'),

    PAYMENT_PROVIDER: z.enum(['mock', 'stripe', 'razorpay']).default('mock'),
    PAYMENT_WEBHOOK_SECRET: z.string().optional().default(''),

    MAPS_PROVIDER: z.enum(['osm', 'google']).default('osm'),
    GOOGLE_MAPS_API_KEY: z.string().optional().default(''),

    STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    STORAGE_BUCKET: z.string().optional().default('allgo-uploads'),
    S3_REGION: z.string().optional().default('us-east-1'),
    S3_ENDPOINT: z.string().optional().default(''),
    S3_ACCESS_KEY_ID: z.string().optional().default(''),
    S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
    S3_PUBLIC_URL: z.string().optional().default(''),

    PUSH_PROVIDER: z.enum(['console', 'expo', 'fcm']).default('console'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.PAYMENT_PROVIDER === 'mock') {
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENT_PROVIDER'],
        message: 'PAYMENT_PROVIDER=mock is forbidden when NODE_ENV=production',
      });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(
  envSource: Record<string, string | undefined> = process.env,
): ServerEnv {
  if (cachedServerEnv && envSource === process.env) {
    return cachedServerEnv;
  }

  const parsed = serverEnvSchema.safeParse(envSource);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${formatted}`);
  }

  if (envSource === process.env) {
    cachedServerEnv = parsed.data;
  }
  return parsed.data;
}

export function resetServerEnvCache(): void {
  cachedServerEnv = null;
}

export function getAppOrigins(
  env: Pick<
    ServerEnv,
    'ADMIN_APP_URL' | 'CUSTOMER_APP_URL' | 'MERCHANT_APP_URL' | 'DRIVER_APP_URL'
  >,
): string[] {
  return Array.from(
    new Set(
      [env.ADMIN_APP_URL, env.CUSTOMER_APP_URL, env.MERCHANT_APP_URL, env.DRIVER_APP_URL].filter(
        Boolean,
      ),
    ),
  );
}

export function getCorsOrigins(
  env: Pick<
    ServerEnv,
    'CORS_ORIGINS' | 'ADMIN_APP_URL' | 'CUSTOMER_APP_URL' | 'MERCHANT_APP_URL' | 'DRIVER_APP_URL'
  >,
): string[] {
  const explicitCors = csvToArray(env.CORS_ORIGINS);
  return Array.from(new Set([...explicitCors, ...getAppOrigins(env)]));
}

export function getBetterAuthTrustedOrigins(
  env: Pick<
    ServerEnv,
    | 'BETTER_AUTH_TRUSTED_ORIGINS'
    | 'ADMIN_APP_URL'
    | 'CUSTOMER_APP_URL'
    | 'MERCHANT_APP_URL'
    | 'DRIVER_APP_URL'
  >,
): string[] {
  const explicitTrusted = csvToArray(env.BETTER_AUTH_TRUSTED_ORIGINS);
  return Array.from(new Set([...explicitTrusted, ...getAppOrigins(env)]));
}

export function getAllowedOrigins(
  env: Pick<
    ServerEnv,
    | 'CORS_ORIGINS'
    | 'BETTER_AUTH_TRUSTED_ORIGINS'
    | 'ADMIN_APP_URL'
    | 'CUSTOMER_APP_URL'
    | 'MERCHANT_APP_URL'
    | 'DRIVER_APP_URL'
  >,
): string[] {
  return Array.from(new Set([...getCorsOrigins(env), ...getBetterAuthTrustedOrigins(env)]));
}

export interface CorsConfig {
  origins: string[];
  credentials: boolean;
  methods: string[];
  allowedHeaders: string[];
}

export function buildCorsConfig(env: ServerEnv): CorsConfig {
  const origins = getCorsOrigins(env);
  if (origins.includes('*')) {
    throw new Error('Wildcard CORS origin (*) is forbidden with credentialed requests');
  }
  return {
    origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-App-Id',
      'X-App-Version',
      'X-Device-Id',
      'X-Device-Name',
      'X-Device-Type',
      'X-Idempotency-Key',
      'X-Request-Id',
    ],
  };
}

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default('AllGo'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const apiUrl =
    process.env['NEXT_PUBLIC_API_URL'] ||
    (process.env['NODE_ENV'] !== 'production' ? 'http://localhost:3000' : '');
  if (!apiUrl) {
    throw new Error('NEXT_PUBLIC_API_URL must be configured in production');
  }
  return publicEnvSchema.parse({
    NEXT_PUBLIC_API_URL: apiUrl,
    NEXT_PUBLIC_APP_NAME: process.env['NEXT_PUBLIC_APP_NAME'] || 'AllGo',
  });
}

export function getWebApiBaseUrl(): string {
  return getPublicEnv().NEXT_PUBLIC_API_URL;
}
