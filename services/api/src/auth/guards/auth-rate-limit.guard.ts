import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { RedisService } from '../../redis/redis.service.js';

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly memCounters = new Map<string, { count: number; expiresAt: number }>();

  constructor(@Optional() private readonly redis?: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const path = String(req.route?.path || req.url || 'auth').split('?')[0] || 'auth';
    const ip = this.extractIp(req);
    const identifier = String(req.body?.identifier || req.body?.email || req.body?.phone || 'anon')
      .trim()
      .toLowerCase();

    const maxAttempts = path.includes('lookup') ? 30 : 12;
    const windowSeconds = 60;
    const key = `auth:ratelimit:${path}:${ip}:${identifier}`;

    const count = await this.incrementWindow(key, windowSeconds);
    if (count > maxAttempts) {
      if (res && typeof res.setHeader === 'function') {
        res.setHeader('Retry-After', String(windowSeconds));
      }
      throw new HttpException(
        'Too many authentication attempts. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private async incrementWindow(key: string, windowSeconds: number): Promise<number> {
    if (this.redis) {
      try {
        const currentRaw = await this.redis.get(key);
        const nextCount = (currentRaw ? Number.parseInt(currentRaw, 10) || 0 : 0) + 1;
        await this.redis.setex(key, windowSeconds, String(nextCount));
        return nextCount;
      } catch {
        // Fallback to in-memory counter if Redis is unavailable
      }
    }

    const now = Date.now();
    const existing = this.memCounters.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.memCounters.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
      return 1;
    }
    existing.count += 1;
    return existing.count;
  }

  private extractIp(req: any): string {
    const rawForwarded = req.headers?.['x-forwarded-for'];
    if (typeof rawForwarded === 'string') {
      return rawForwarded.split(',')[0]?.trim() || '127.0.0.1';
    }
    if (Array.isArray(rawForwarded) && rawForwarded[0]) {
      return rawForwarded[0].split(',')[0]?.trim() || '127.0.0.1';
    }
    return req.socket?.remoteAddress || req.ip || '127.0.0.1';
  }
}
