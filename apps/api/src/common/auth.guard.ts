import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { resolveAuthenticatedIdentity } from '@org/auth';
import type { AppId, PlatformRole } from '@org/constants';
import {
  AuthorizationError,
  assertPlatformPermission,
  type PlatformPermission,
} from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  identity?: AuthenticatedIdentity;
}

function toFetchHeaders(req: Request): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }
  return headers;
}

export const PLATFORM_PERMISSION_KEY = 'platform_permission';
export const RequirePlatformPermission = (permission: PlatformPermission) =>
  SetMetadata(PLATFORM_PERMISSION_KEY, permission);

export const PLATFORM_ROLES_KEY = 'platform_roles';
export const RequirePlatformRole = (...roles: PlatformRole[]) =>
  SetMetadata(PLATFORM_ROLES_KEY, roles);

export const APP_ACCESS_KEY = 'required_app_access';
export const RequireAppAccess = (appId: AppId) => SetMetadata(APP_ACCESS_KEY, appId);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const identity = await resolveAuthenticatedIdentity(toFetchHeaders(req));
    if (!identity) {
      throw new UnauthorizedException('Authentication required');
    }
    if (identity.banned) {
      throw new AuthorizationError('Account is suspended');
    }
    const appHeader = typeof req.headers['x-app-id'] === 'string' ? req.headers['x-app-id'] : '';
    const blockedStatuses = new Set(['deleted', 'suspended', 'deactivated', 'revoked']);
    if (appHeader) {
      const appAccessStatus = identity.appAccess.find((a) => a.appId === appHeader)?.status as
        | string
        | undefined;
      if (appAccessStatus && blockedStatuses.has(appAccessStatus)) {
        throw new AuthorizationError(`Account access for ${appHeader} is suspended or revoked`);
      }
    }
    if (appHeader === 'customer') {
      const custStatus = identity.customerProfile?.status as string | undefined;
      if (custStatus && blockedStatuses.has(custStatus)) {
        throw new AuthorizationError('Customer account is suspended or deleted');
      }
    } else if (appHeader === 'admin') {
      const staffStatus = identity.platformStaff?.status as string | undefined;
      if (staffStatus && (blockedStatuses.has(staffStatus) || staffStatus === 'inactive')) {
        throw new AuthorizationError('Admin staff account is suspended or inactive');
      }
    }
    req.identity = identity;

    const requiredRoles = this.reflector.getAllAndOverride<PlatformRole[] | undefined>(
      PLATFORM_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredRoles && requiredRoles.length > 0) {
      const staff = identity.platformStaff;
      if (!staff || staff.status !== 'active' || !requiredRoles.includes(staff.role)) {
        throw new AuthorizationError('Required platform role missing');
      }
    }

    const requiredPermission = this.reflector.getAllAndOverride<PlatformPermission | undefined>(
      PLATFORM_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredPermission) {
      assertPlatformPermission(identity, requiredPermission);
    }

    const requiredApp = this.reflector.getAllAndOverride<AppId | undefined>(APP_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredApp) {
      const hasApp = identity.appAccess.some(
        (access) => access.appId === requiredApp && access.status === 'active',
      );
      if (!hasApp) {
        throw new AuthorizationError(`Active access to ${requiredApp} is required`);
      }
    }

    return true;
  }
}

@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<PlatformRole[] | undefined>(
      PLATFORM_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.identity) {
      throw new UnauthorizedException('Authentication required');
    }
    const staff = req.identity.platformStaff;
    if (!staff || staff.status !== 'active' || !requiredRoles.includes(staff.role)) {
      throw new AuthorizationError('Required platform role missing');
    }
    return true;
  }
}

@Injectable()
export class PlatformPermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermission = this.reflector.getAllAndOverride<PlatformPermission | undefined>(
      PLATFORM_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredPermission) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.identity) {
      throw new UnauthorizedException('Authentication required');
    }
    assertPlatformPermission(req.identity, requiredPermission);
    return true;
  }
}

@Injectable()
export class AppAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredApp = this.reflector.getAllAndOverride<AppId | undefined>(APP_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredApp) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.identity) {
      throw new UnauthorizedException('Authentication required');
    }
    const hasApp = req.identity.appAccess.some(
      (access) => access.appId === requiredApp && access.status === 'active',
    );
    if (!hasApp) {
      throw new AuthorizationError(`Active access to ${requiredApp} is required`);
    }
    return true;
  }
}

export const CurrentIdentity = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedIdentity => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.identity) {
      throw new UnauthorizedException('Identity not resolved');
    }
    return req.identity;
  },
);
