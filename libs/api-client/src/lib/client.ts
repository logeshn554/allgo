import { ERROR_CODES, HTTP_HEADERS } from '@org/constants';
import type { ApiErrorResponse, LocaleCode } from '@org/types';
import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './openapi.types';

export interface CreateApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  getLocale?: () => LocaleCode | undefined;
  onUnauthorized?: () => void | Promise<void>;
  fetch?: typeof globalThis.fetch;
}

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: ApiErrorResponse;

  constructor(message: string, statusCode: number, code: string, details?: ApiErrorResponse) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function normalizeApiError(error: unknown, statusCode = 500): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (error && typeof error === 'object' && 'message' in error) {
    const candidate = error as Partial<ApiErrorResponse>;
    return new ApiClientError(
      String(candidate.message ?? 'Request failed'),
      candidate.statusCode ?? statusCode,
      candidate.code ?? ERROR_CODES.INTERNAL_ERROR,
      'path' in candidate && 'timestamp' in candidate ? (candidate as ApiErrorResponse) : undefined,
    );
  }

  return new ApiClientError('Request failed', statusCode, ERROR_CODES.INTERNAL_ERROR);
}

export function createApiClient(options: CreateApiClientOptions) {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
  });

  const authMiddleware: Middleware = {
    async onRequest({ request }) {
      const token = await options.getAccessToken?.();
      if (token) {
        request.headers.set('Authorization', `Bearer ${token}`);
      }
      const locale = options.getLocale?.();
      if (locale) {
        request.headers.set(HTTP_HEADERS.LOCALE, locale);
      }
      return request;
    },
    async onResponse({ response }) {
      if (response.status === 401) {
        await options.onUnauthorized?.();
      }
      return response;
    },
  };

  client.use(authMiddleware);
  return client;
}
