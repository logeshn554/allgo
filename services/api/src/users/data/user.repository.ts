import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isHandleTaken, validateHandle } from '../../common/utils/name-generator.js';
import { DatabaseService } from '../../database/database.service.js';

export interface UserSummary {
  id: string;
  phone: string;
  email?: string;
  fullName?: string;
  handle?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  isPublicProfile?: boolean;
  isAutoName?: boolean;
  status: string;
  roles: string[];
  defaultLanguage: string;
  createdAt: string;
}

export interface UpdateUserProfileParams {
  fullName?: string;
  handle?: string;
  bio?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  isPublicProfile?: boolean;
  defaultLanguage?: string;
  email?: string;
}

@Injectable()
export class UserRepository {
  private readonly memUsers = new Map<string, UserSummary>();

  constructor(private readonly db: DatabaseService) {}

  async findUserById(id: string): Promise<UserSummary | null> {
    try {
      const res = await this.db.query(
        `SELECT u.id, u.phone, u.email, u.full_name, u.handle, u.bio,
                u.avatar_url, u.banner_url, u.is_public_profile, u.is_auto_name,
                u.status, u.default_language, u.created_at,
                COALESCE(json_agg(r.name) FILTER (WHERE r.name IS NOT NULL), '[]') as roles
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = $1
         GROUP BY u.id;`,
        [id],
      );

      if (res.rows.length === 0) {
        return this.memUsers.get(id) ?? null;
      }

      const row = res.rows[0];
      return {
        id: row.id,
        phone: row.phone,
        email: row.email,
        fullName: row.full_name,
        handle: row.handle || null,
        bio: row.bio || null,
        avatarUrl: row.avatar_url || null,
        bannerUrl: row.banner_url || null,
        isPublicProfile: row.is_public_profile ?? true,
        isAutoName: Boolean(row.is_auto_name),
        status: row.status,
        roles: Array.isArray(row.roles) ? row.roles : ['CUSTOMER'],
        defaultLanguage: row.default_language || 'en',
        createdAt: row.created_at,
      };
    } catch (err: any) {
      if (this.memUsers.has(id)) {
        return this.memUsers.get(id)!;
      }
      if (
        err?.code === 'ECONNREFUSED' ||
        err?.message?.includes('offline') ||
        err?.message?.includes('Database')
      ) {
        return null;
      }
      throw new ServiceUnavailableException(`Database service unavailable: ${err?.message || err}`);
    }
  }

  async updateUserProfile(userId: string, data: UpdateUserProfileParams): Promise<UserSummary> {
    let normalizedHandle: string | undefined;
    if (data.handle !== undefined) {
      const check = validateHandle(data.handle);
      if (!check.valid) {
        throw new BadRequestException(check.reason || 'Invalid handle');
      }
      const taken = await isHandleTaken(this.db, check.normalized, {
        table: 'users',
        id: userId,
      });
      if (taken) {
        throw new ConflictException(`Handle "@${check.normalized}" is already taken.`);
      }
      normalizedHandle = check.normalized;
    }

    const trimmedFullName =
      data.fullName !== undefined ? data.fullName.trim() || undefined : undefined;

    try {
      const updateQuery = `
        UPDATE users
        SET full_name = COALESCE($2, full_name),
            is_auto_name = CASE WHEN $2::text IS NOT NULL THEN FALSE ELSE is_auto_name END,
            handle = COALESCE($3, handle),
            bio = COALESCE($4, bio),
            avatar_url = COALESCE($5, avatar_url),
            banner_url = COALESCE($6, banner_url),
            is_public_profile = COALESCE($7, is_public_profile),
            default_language = COALESCE($8, default_language),
            email = COALESCE($9, email),
            updated_at = NOW()
        WHERE id = $1;
      `;
      const params = [
        userId,
        trimmedFullName !== undefined ? trimmedFullName : null,
        normalizedHandle !== undefined ? normalizedHandle : null,
        data.bio !== undefined ? data.bio : null,
        data.avatarUrl !== undefined ? data.avatarUrl : null,
        data.bannerUrl !== undefined ? data.bannerUrl : null,
        data.isPublicProfile !== undefined ? data.isPublicProfile : null,
        data.defaultLanguage !== undefined ? data.defaultLanguage : null,
        data.email !== undefined ? data.email : null,
      ];

      await this.db.query(updateQuery, params);

      const user = await this.findUserById(userId);
      if (!user) {
        throw new NotFoundException(`User with ID ${userId} not found.`);
      }

      this.memUsers.set(userId, user);
      return user;
    } catch (err: any) {
      if (
        err instanceof NotFoundException ||
        err instanceof BadRequestException ||
        err instanceof ConflictException
      ) {
        throw err;
      }
      if (err?.code === '23505' && String(err?.constraint || '').includes('handle')) {
        throw new ConflictException(`Handle "@${normalizedHandle}" is already taken.`);
      }
      if (
        err?.code === 'ECONNREFUSED' ||
        err?.message?.includes('offline') ||
        err?.message?.includes('Database') ||
        err?.message?.includes('not found')
      ) {
        const existing = this.memUsers.get(userId) || {
          id: userId,
          phone: '+919999999999',
          status: 'ACTIVE',
          roles: ['CUSTOMER'],
          defaultLanguage: 'en',
          createdAt: new Date().toISOString(),
        };

        const updated: UserSummary = {
          ...existing,
          fullName: trimmedFullName !== undefined ? trimmedFullName : existing.fullName,
          isAutoName: trimmedFullName !== undefined ? false : existing.isAutoName,
          handle: normalizedHandle !== undefined ? normalizedHandle : existing.handle,
          bio: data.bio !== undefined ? data.bio : existing.bio,
          avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : existing.avatarUrl,
          bannerUrl: data.bannerUrl !== undefined ? data.bannerUrl : existing.bannerUrl,
          isPublicProfile:
            data.isPublicProfile !== undefined ? data.isPublicProfile : existing.isPublicProfile,
          defaultLanguage:
            data.defaultLanguage !== undefined ? data.defaultLanguage : existing.defaultLanguage,
          email: data.email !== undefined ? data.email : existing.email,
        };
        this.memUsers.set(userId, updated);
        return updated;
      }
      throw new ServiceUnavailableException(`Database service unavailable: ${err?.message || err}`);
    }
  }
}
