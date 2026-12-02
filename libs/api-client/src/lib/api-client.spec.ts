import { ERROR_CODES, HTTP_HEADERS } from '@org/constants';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient, normalizeApiError, queryKeys } from '../index';

describe('@org/api-client', () => {
  it('injects Authorization and Locale headers and notifies on 401', async () => {
    const onUnauthorized = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:3333',
      getAccessToken: () => 'jwt-token',
      getLocale: () => 'en',
      onUnauthorized,
      fetch: fetchMock,
    });

    await client.GET('/api/health');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(request.headers.get(HTTP_HEADERS.LOCALE)).toBe('en');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('normalizes API error responses into ApiClientError', () => {
    const err = normalizeApiError(
      {
        statusCode: 409,
        code: ERROR_CODES.CONFLICT,
        message: 'Email already exists',
        path: '/api/auth/register',
        timestamp: '2026-12-02T00:00:00.000Z',
      },
      409,
    );

    expect(err).toBeInstanceOf(ApiClientError);
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe(ERROR_CODES.CONFLICT);
  });

  it('builds stable query keys', () => {
    expect(queryKeys.products.detail('p1')).toEqual(['products', 'detail', 'p1']);
    expect(queryKeys.orders.list({ page: 1 })).toEqual(['orders', 'list', { page: 1 }]);
  });
});
