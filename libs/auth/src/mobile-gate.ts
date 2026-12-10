import type { AuthenticatedIdentity } from '@org/types';
import {
  resolveIdentityRoute,
  type IdentityRouteState,
  type MobileAppId,
} from './client';

export interface MobileAuthGateClient {
  getToken(): Promise<string | null>;
  clearToken(): Promise<void>;
  signOut?(): Promise<unknown>;
}

export interface MobileGateApiClient {
  getMe(): Promise<AuthenticatedIdentity>;
}

export interface ResolveBootRouteOptions {
  appId: MobileAppId;
  authClient: MobileAuthGateClient;
  apiClient: MobileGateApiClient;
  getCrashRecoveryRoute?: (identity: AuthenticatedIdentity) => Promise<string | null> | string | null;
}

export interface BootRouteResult {
  target: IdentityRouteState | 'retry';
  identity: AuthenticatedIdentity | null;
  crashRecoveryRoute: string | null;
}

/**
 * Shared boot & crash-recovery resolver for AllGo mobile apps.
 * Validates persisted token against /me, checks app access/onboarding status,
 * and checks for an active order/delivery crash-recovery route.
 */
export async function resolveBootRoute(
  options: ResolveBootRouteOptions,
): Promise<BootRouteResult> {
  const token = await options.authClient.getToken();
  if (!token) {
    return { target: 'login', identity: null, crashRecoveryRoute: null };
  }

  try {
    const identity = await options.apiClient.getMe();
    const target = resolveIdentityRoute(identity, options.appId);
    if (target !== 'home') {
      return { target, identity, crashRecoveryRoute: null };
    }

    const crashRecoveryRoute = options.getCrashRecoveryRoute
      ? await options.getCrashRecoveryRoute(identity)
      : null;

    return { target, identity, crashRecoveryRoute };
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null
        ? ((err as { statusCode?: number; status?: number }).statusCode ??
            (err as { status?: number }).status)
        : undefined;
    if (status === 401 || status === 403) {
      await options.authClient.clearToken();
      return { target: 'login', identity: null, crashRecoveryRoute: null };
    }
    return { target: 'retry', identity: null, crashRecoveryRoute: null };
  }
}

export interface SafeSignOutOptions {
  authClient: MobileAuthGateClient;
  userId?: string | null;
  clearOutbox?: (userId: string) => Promise<void>;
}

/**
 * Safe sign-out: best-effort server sign-out, wipes per-user SQLite outbox,
 * and clears SecureStore token.
 */
export async function performSafeSignOut(options: SafeSignOutOptions): Promise<void> {
  try {
    if (options.authClient.signOut) {
      await options.authClient.signOut();
    }
  } catch {
    // best-effort server revocation
  } finally {
    if (options.userId && options.clearOutbox) {
      try {
        await options.clearOutbox(options.userId);
      } catch {
        // ensure token is still cleared
      }
    }
    await options.authClient.clearToken();
  }
}
