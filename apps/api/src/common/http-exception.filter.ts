import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { AuthorizationError } from '@org/permissions';
import type { Request, Response } from 'express';

const SENSITIVE_ERROR_PATTERN =
  /failed query:|postgres|drizzle|econnrefused|etimedout|password|secret|token|select\s+["\w]|insert\s+into|update\s+["\w]|delete\s+from/i;

function toSafeClientErrorMessage(error: Error, isProduction: boolean): string {
  if (isProduction) {
    return 'An unexpected error occurred';
  }
  if (SENSITIVE_ERROR_PATTERN.test(error.message)) {
    return 'A temporary service error occurred. Please try again.';
  }
  return error.message || 'An unexpected error occurred';
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const isProduction = process.env['NODE_ENV'] === 'production';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown;

    if (exception instanceof AuthorizationError) {
      status = exception.statusCode;
      code = exception.code;
      message = exception.message;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = `HTTP_${status}`;
      const response = exception.getResponse();

      if (typeof response === 'string') {
        message = response;
      } else if (typeof response === 'object' && response !== null) {
        const obj = response as Record<string, unknown>;
        if (Array.isArray(obj['message'])) {
          message = 'Validation failed';
          code = (obj['code'] as string) || 'VALIDATION_ERROR';
          details = obj['details'] ?? obj['message'];
        } else {
          message = (obj['message'] as string) || exception.message;
          code = (obj['code'] as string) || `HTTP_${status}`;
          details = obj['details'];
        }
      }
    } else if (exception instanceof Error) {
      message = toSafeClientErrorMessage(exception, isProduction);
      this.logger.error(
        JSON.stringify({
          method: req?.method,
          path: req?.originalUrl || req?.url,
          status,
          code,
          errorName: exception.name,
          message: exception.message,
        }),
        exception.stack,
      );
    } else {
      this.logger.error(
        JSON.stringify({
          method: req?.method,
          path: req?.originalUrl || req?.url,
          status,
          code,
          exception: String(exception),
        }),
      );
    }

    if (status >= 400 && status < 500) {
      this.logger.warn(
        JSON.stringify({
          method: req?.method,
          path: req?.originalUrl || req?.url,
          status,
          code,
          message,
        }),
      );
    }

    if (res.headersSent) {
      return;
    }

    res.status(status).json({
      success: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }
}
