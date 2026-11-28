import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ConfigService } from './config/config.service.js';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Register Global Validation Pipe
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Trust upstream proxy (Cloudflare/Load Balancer/Nginx)
  try {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  } catch {
    // Adapter may not support trust proxy in non-express environments
  }

  const configService = app.get(ConfigService);

  // Security headers middleware
  app.use((_req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
    if (configService.nodeEnv === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Strict CORS allowlist (with local dev origins in non-production)
  const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const devOrigins =
    configService.nodeEnv === 'production'
      ? []
      : [
          'http://localhost:3000',
          'http://localhost:3001',
          'http://localhost:3002',
          'http://localhost:3003',
          'http://localhost:3004',
          'http://localhost:3005',
          'http://127.0.0.1:3000',
          'http://127.0.0.1:3001',
          'http://127.0.0.1:3002',
          'http://127.0.0.1:3003',
          'http://127.0.0.1:3004',
          'http://127.0.0.1:3005',
        ];
  const allowedOrigins = new Set([...configuredOrigins, ...devOrigins]);

  // Enable Cross-Origin Resource Sharing for Web & Mobile Clients
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow non-browser requests (mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) return callback(null, true);
      if (
        configService.nodeEnv !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-AllGo-Role',
      'X-AllGo-Client',
      'X-AllGo-App',
      'X-AllGo-Device-Id',
      'X-AllGo-CSRF',
      'Accept-Language',
    ],
    credentials: true,
  });

  // Configure OpenAPI / Swagger Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('AllGo Super-App Core REST API')
    .setDescription(
      'Production NestJS backend for AllGo multi-vertical mobility and delivery platform',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication and phone OTP verification')
    .addTag('users', 'User identity and role authorization')
    .addTag('health', 'System and infrastructure health checks')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = configService.port;
  await app.listen(port, '0.0.0.0');
  logger.log(`AllGo Core API server running on port ${port} [Env: ${configService.nodeEnv}]`);
  logger.log(`OpenAPI documentation accessible at /docs (port ${port})`);
}

// Start if directly invoked
if (process.argv[1] && process.argv[1].includes('main')) {
  bootstrap().catch((err) => {
    console.error('Fatal API bootstrap error:', err);
    process.exit(1);
  });
}

export { bootstrap };
