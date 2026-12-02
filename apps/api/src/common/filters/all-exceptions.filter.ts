import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ERROR_CODES } from '@org/constants';
import { getPrismaConflictTarget, isPrismaKnownError, PRISMA_ERROR_CODES } from '@org/database';
import type { ApiErrorResponse, ValidationIssue } from '@org/types';

interface HttpRequestLike {
  url?: string;
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface HttpResponseLike {
  status(code: number): HttpResponseLike;
  json(body: unknown): unknown;
}

const STATUS_TO_ERROR_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: ERROR_CODES.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ERROR_CODES.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ERROR_CODES.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ERROR_CODES.NOT_FOUND,
  [HttpStatus.CONFLICT]: ERROR_CODES.CONFLICT,
  [HttpStatus.TOO_MANY_REQUESTS]: ERROR_CODES.TOO_MANY_REQUESTS,
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<HttpResponseLike>();
    const request = ctx.getRequest<HttpRequestLike>();

    const payload = this.buildErrorPayload(exception, request);
    if (payload.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method ?? 'HTTP'} ${request.url ?? '/'} -> ${payload.statusCode}: ${payload.message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(payload.statusCode).json(payload);
  }

  private buildErrorPayload(exception: unknown, request: HttpRequestLike): ApiErrorResponse {
    const timestamp = new Date().toISOString();
    const path = request.url ?? '/';
    const requestIdHeader = request.headers['x-request-id'];
    const requestId = Array.isArray(requestIdHeader) ? requestIdHeader[0] : requestIdHeader;

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const rawResponse = exception.getResponse();
      const responseObj =
        typeof rawResponse === 'object' && rawResponse !== null
          ? (rawResponse as {
              message?: string | string[];
              code?: string;
              issues?: ValidationIssue[];
            })
          : undefined;

      const message = Array.isArray(responseObj?.message)
        ? responseObj.message.join(', ')
        : (responseObj?.message ??
          (typeof rawResponse === 'string' ? rawResponse : exception.message));

      return {
        statusCode,
        code: responseObj?.code ?? STATUS_TO_ERROR_CODE[statusCode] ?? ERROR_CODES.INTERNAL_ERROR,
        message,
        ...(responseObj?.issues ? { issues: responseObj.issues } : {}),
        path,
        timestamp,
        ...(requestId ? { requestId } : {}),
      };
    }

    if (isPrismaKnownError(exception)) {
      if (exception.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT) {
        const target = getPrismaConflictTarget(exception);
        return {
          statusCode: HttpStatus.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          message: target ? `Duplicate value for ${target}` : 'Resource already exists',
          path,
          timestamp,
          ...(requestId ? { requestId } : {}),
        };
      }

      if (exception.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) {
        return {
          statusCode: HttpStatus.NOT_FOUND,
          code: ERROR_CODES.NOT_FOUND,
          message: 'Requested record was not found',
          path,
          timestamp,
          ...(requestId ? { requestId } : {}),
        };
      }

      if (exception.code === PRISMA_ERROR_CODES.FOREIGN_KEY_CONSTRAINT) {
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          code: ERROR_CODES.BAD_REQUEST,
          message: 'Invalid relation reference',
          path,
          timestamp,
          ...(requestId ? { requestId } : {}),
        };
      }
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
      path,
      timestamp,
      ...(requestId ? { requestId } : {}),
    };
  }
}
