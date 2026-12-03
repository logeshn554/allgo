import { createAuthClient } from 'better-auth/react';
import { adminClient, organizationClient, phoneNumberClient } from 'better-auth/client/plugins';
import type { AppId } from '@org/constants';

export interface CreateAppAuthClientOptions {
  baseURL: string;
  appId: AppId;
  appVersion?: string;
}

export function createAppAuthClient(options: CreateAppAuthClientOptions) {
  return createAuthClient({
    baseURL: options.baseURL,
    basePath: '/api/auth',
    fetchOptions: {
      credentials: 'include',
      headers: {
        'x-app-id': options.appId,
        ...(options.appVersion ? { 'x-app-version': options.appVersion } : {}),
      },
    },
    plugins: [phoneNumberClient(), adminClient(), organizationClient()],
  });
}

export type AppAuthClient = ReturnType<typeof createAppAuthClient>;
