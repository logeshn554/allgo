import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_PREFIX, SWAGGER_PATH } from '@org/constants';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({
    origin: config.getOrThrow<string[]>('app.corsOrigins'),
    credentials: true,
  });
  app.enableShutdownHooks();

  const swaggerEnabled = config.get<boolean>('app.swaggerEnabled') ?? true;
  if (swaggerEnabled) {
    const rawDocument = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Allgo API').setVersion('1.0').addBearerAuth().build(),
    );
    SwaggerModule.setup(SWAGGER_PATH, app, cleanupOpenApiDoc(rawDocument));
  }

  const port = config.getOrThrow<number>('app.port');
  await app.listen(port);
  // Set when Nx waits for this server to be ready
  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      // Function keeps TypeScript and bundlers from rewriting or bundling the import
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }
  app
    .get(Logger)
    .log(
      `API: http://localhost:${port}/${API_PREFIX}  |  Docs: http://localhost:${port}/${SWAGGER_PATH}`,
    );
}

bootstrap();
