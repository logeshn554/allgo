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
}

export function createApiClient(config: ApiClientConfig) {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');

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

    const response = await fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers,
      credentials: config.getToken ? 'omit' : 'include',
    });

    const json = (await response.json()) as ApiResponse<T>;
    if (!response.ok || !json.success) {
      const err = !json.success ? json.error : { code: 'HTTP_ERROR', message: response.statusText };
      throw new ApiClientError(err.message, err.code, response.status, err.details);
    }

    return json.data;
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
