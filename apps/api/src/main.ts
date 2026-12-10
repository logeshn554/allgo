import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { getAuthServer } from '@org/auth';
import { buildCorsConfig, getServerEnv } from '@org/env';
import { toNodeHandler } from 'better-auth/node';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app/app.module';
import { GlobalExceptionFilter } from './common/http-exception.filter';
import { ResponseEnvelopeInterceptor } from './common/response.interceptor';

async function bootstrap() {
  const env = getServerEnv();
  const corsConfig = buildCorsConfig(env);

  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  app.use(helmet());

  app.enableCors({
    origin: corsConfig.origins,
    credentials: corsConfig.credentials,
    methods: corsConfig.methods,
    allowedHeaders: corsConfig.allowedHeaders,
  });

  const authHandler = toNodeHandler(getAuthServer());
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.url.startsWith('/api/auth')) {
      Promise.resolve(authHandler(req, res)).catch((err: unknown) => {
        Logger.error('Auth handler failed', err instanceof Error ? err.stack : String(err));
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            error: {
              code: 'AUTH_SERVICE_ERROR',
              message: 'Authentication service is temporarily unavailable. Please try again.',
            },
          });
        }
      });
      return;
    }
    next();
  });

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true }));

  const globalPrefix = 'api';
  app.setGlobalPrefix(globalPrefix);
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());

  if (env.SWAGGER_ENABLED) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('AllGo API')
      .setDescription('Unified Commerce, Home Kitchen & Mobility Super-App API')
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('allgo.session_token')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);

    // Resolve swagger-ui-dist at runtime via Node require so static UI assets load reliably
    const runtimeRequire = createRequire(__filename);
    const swaggerPkgDir = dirname(runtimeRequire.resolve('@nestjs/swagger/package.json'));
    const swaggerUiDistDir = dirname(
      runtimeRequire.resolve('swagger-ui-dist/package.json', { paths: [swaggerPkgDir] }),
    );
    const swaggerStatic = express.static(swaggerUiDistDir, { index: false });

    SwaggerModule.setup('docs', app, document, {
      useGlobalPrefix: false,
      jsonDocumentUrl: 'docs-json',
      swaggerOptions: { persistAuthorization: true },
    });
    SwaggerModule.setup('docs', app, document, {
      useGlobalPrefix: true,
      jsonDocumentUrl: 'docs-json',
      swaggerOptions: { persistAuthorization: true },
    });

    app.use('/docs', swaggerStatic);
    app.use(`/${globalPrefix}/docs`, swaggerStatic);
  }

  await app.listen(env.PORT);

  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }

  Logger.log(`AllGo API running on http://localhost:${env.PORT}/${globalPrefix}`);
  if (env.SWAGGER_ENABLED) {
    Logger.log(`Swagger Docs available at http://localhost:${env.PORT}/docs`);
  }
}

bootstrap();
