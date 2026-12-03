import { BadRequestException, Controller, Get, Param, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response as ExpressResponse } from 'express';
import { StorageService } from './storage.service';

const SAFE_USER_ID = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_FILENAME = /^[a-f0-9-]{8,64}\.(png|jpg|webp)$/;

@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private readonly storageService: StorageService) {}

  @Get('avatars/:userId/:filename')
  async getAvatar(
    @Param('userId') userId: string,
    @Param('filename') filename: string,
    @Res() res: ExpressResponse,
  ) {
    if (!SAFE_USER_ID.test(userId) || !SAFE_FILENAME.test(filename)) {
      throw new BadRequestException('Invalid media path');
    }

    const key = `avatars/${userId}/${filename}`;
    const { buffer, contentType } = await this.storageService.readObject(key);

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(buffer);
  }
}
