import type { AppId } from '@org/constants';
import type { ApiResponse, AuthenticatedIdentity } from '@org/types';

export class ApiClientError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(message: string, code = 'API_ERROR', statusCode = 500, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  appId: AppId;
  getToken?: () => Promise<string | null> | string | null;
  getDeviceId?: () => string | null;
  timeoutMs?: number;
}

export function createApiClient(config: ApiClientConfig) {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const defaultTimeoutMs = config.timeoutMs ?? 15_000;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('x-app-id', config.appId);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }

    const token = config.getToken ? await config.getToken() : null;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const deviceId = config.getDeviceId ? config.getDeviceId() : null;
    if (deviceId) {
      headers.set('x-device-id', deviceId);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, defaultTimeoutMs);

    const callerSignal = init.signal;
    const onCallerAbort = () => controller.abort();
    if (callerSignal) {
      if (callerSignal.aborted) {
        clearTimeout(timer);
        controller.abort();
      } else {
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api${path}`, {
        ...init,
        headers,
        signal: controller.signal,
        credentials: config.getToken ? 'omit' : 'include',
      });
    } catch (err) {
      if (timedOut) {
        throw new ApiClientError('Request timed out', 'REQUEST_TIMEOUT', 408);
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    }

    const rawText = await response.text();
    let parsed: ApiResponse<T> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as ApiResponse<T>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      if (parsed && !parsed.success && parsed.error) {
        throw new ApiClientError(
          parsed.error.message,
          parsed.error.code,
          response.status,
          parsed.error.details,
        );
      }
      throw new ApiClientError(
        rawText || response.statusText || `HTTP ${response.status}`,
        'HTTP_ERROR',
        response.status,
      );
    }

    if (response.status === 204 || !rawText) {
      return undefined as T;
    }

    if (!parsed) {
      throw new ApiClientError(
        'Invalid JSON response from server',
        'INVALID_JSON',
        response.status,
      );
    }

    if (!parsed.success) {
      throw new ApiClientError(
        parsed.error.message,
        parsed.error.code,
        response.status,
        parsed.error.details,
      );
    }

    return parsed.data;
  }

  return {
    request,
    get: <T>(path: string) => request<T>(path, { method: 'GET' }),
    post: <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
      request<T>(path, {
        method: 'POST',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        headers,
      }),
    patch: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'PATCH',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
    getMe: () => request<AuthenticatedIdentity>('/me', { method: 'GET' }),
  };
}

export type AppApiClient = ReturnType<typeof createApiClient>;
