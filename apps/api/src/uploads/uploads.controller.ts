import {
  BadRequestException,
  Controller,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  type OnModuleDestroy,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedIdentity } from '@org/types';
import type { Request as ExpressRequest } from 'express';
import { randomUUID } from 'node:crypto';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { StorageService } from './storage.service';

const ALLOWED_IMAGE_MIME_TYPES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const UPLOAD_WINDOW_MS = 60_000;
const MAX_UPLOADS_PER_WINDOW = 10;

interface UploadedImageFile {
  mimetype: string;
  buffer: Buffer;
}

function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

@ApiTags('Uploads')
@Controller('uploads')
@UseGuards(AuthGuard)
@ApiBearerAuth()
@ApiCookieAuth('allgo.session_token')
export class UploadsController implements OnModuleDestroy {
  private readonly uploadRateBuckets = new Map<string, number[]>();
  private static readonly MAX_BUCKETS = 2000;

  constructor(private readonly storageService: StorageService) {}

  onModuleDestroy(): void {
    this.uploadRateBuckets.clear();
  }

  private enforceUploadRateLimit(userId: string): void {
    const now = Date.now();
    if (this.uploadRateBuckets.size > 500) {
      for (const [key, timestamps] of this.uploadRateBuckets.entries()) {
        const active = timestamps.filter((ts) => now - ts < UPLOAD_WINDOW_MS);
        if (active.length === 0) {
          this.uploadRateBuckets.delete(key);
        } else {
          this.uploadRateBuckets.set(key, active);
        }
      }
      while (this.uploadRateBuckets.size >= UploadsController.MAX_BUCKETS) {
        const oldestKey = this.uploadRateBuckets.keys().next().value;
        if (oldestKey === undefined) break;
        this.uploadRateBuckets.delete(oldestKey);
      }
    }
    const recent = (this.uploadRateBuckets.get(userId) ?? []).filter(
      (ts) => now - ts < UPLOAD_WINDOW_MS,
    );
    if (recent.length >= MAX_UPLOADS_PER_WINDOW) {
      throw new HttpException(
        'Too many uploads. Please wait a minute before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.uploadRateBuckets.set(userId, recent);
  }

  @Post('avatar')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_BYTES } }))
  async uploadAvatar(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() req: ExpressRequest,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    if (identity.banned) {
      throw new ForbiddenException('Suspended accounts cannot upload files');
    }

    this.enforceUploadRateLimit(identity.userId);

    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Please select an image file to upload');
    }

    const declaredExt = ALLOWED_IMAGE_MIME_TYPES.get(file.mimetype);
    const detectedExt = detectImageExtension(file.buffer);
    if (!declaredExt || !detectedExt || declaredExt !== detectedExt) {
      throw new BadRequestException('Invalid image file. Only PNG, JPG, and WebP are supported');
    }

    const filename = `${randomUUID()}.${detectedExt}`;
    const key = `avatars/${identity.userId}/${filename}`;
    const configuredOrigin = process.env['BETTER_AUTH_URL']?.replace(/\/$/, '');
    const host = req.get('host');
    const originUrl = host ? `${req.protocol}://${host}` : configuredOrigin;
    if (!originUrl) {
      throw new BadRequestException('Unable to determine public upload origin URL');
    }

    return this.storageService.uploadObject({
      key,
      body: file.buffer,
      contentType: file.mimetype,
      viewPath: `/api/media/avatars/${encodeURIComponent(identity.userId)}/${encodeURIComponent(filename)}`,
      originUrl,
    });
  }
}
