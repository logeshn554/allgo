import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getServerEnv } from '@org/env';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks);
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client | null = null;

  private resolveLocalPath(key: string): string {
    const baseDir = resolve(process.cwd(), 'uploads');
    const target = resolve(baseDir, key);
    if (target !== baseDir && !target.startsWith(`${baseDir}${sep}`)) {
      throw new BadRequestException('Invalid storage key');
    }
    return target;
  }

  private getS3Client(): S3Client {
    if (this.s3Client) {
      return this.s3Client;
    }

    const env = getServerEnv();
    this.s3Client = new S3Client({
      region: env.S3_REGION || 'us-east-1',
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
    return this.s3Client;
  }

  private isS3Configured(): boolean {
    const env = getServerEnv();
    return (
      env.STORAGE_PROVIDER === 's3' &&
      Boolean(env.STORAGE_BUCKET) &&
      Boolean(env.S3_ACCESS_KEY_ID) &&
      Boolean(env.S3_SECRET_ACCESS_KEY)
    );
  }

  async uploadObject(params: {
    key: string;
    body: Buffer;
    contentType: string;
    viewPath: string;
    originUrl: string;
  }): Promise<{ key: string; url: string; provider: 's3' | 'local' }> {
    const env = getServerEnv();

    if (this.isS3Configured()) {
      const client = this.getS3Client();
      await client.send(
        new PutObjectCommand({
          Bucket: env.STORAGE_BUCKET,
          Key: params.key,
          Body: params.body,
          ContentType: params.contentType,
        }),
      );

      const url = env.S3_PUBLIC_URL
        ? `${env.S3_PUBLIC_URL.replace(/\/$/, '')}/${params.key}`
        : `${params.originUrl}${params.viewPath}`;

      this.logger.log(`Uploaded ${params.key} to S3 bucket ${env.STORAGE_BUCKET}`);
      return { key: params.key, url, provider: 's3' };
    }

    const localPath = this.resolveLocalPath(params.key);
    await mkdir(dirname(localPath), { recursive: true });
    await writeFile(localPath, params.body);

    const url = `${params.originUrl}${params.viewPath}`;
    this.logger.log(`Uploaded ${params.key} to local storage`);
    return { key: params.key, url, provider: 'local' };
  }

  async readObject(key: string): Promise<{ buffer: Buffer; contentType: string }> {
    const env = getServerEnv();

    if (this.isS3Configured()) {
      try {
        const client = this.getS3Client();
        const result = await client.send(
          new GetObjectCommand({
            Bucket: env.STORAGE_BUCKET,
            Key: key,
          }),
        );
        if (!result.Body) {
          throw new NotFoundException('File not found');
        }
        const buffer = await streamToBuffer(result.Body as Readable);
        return {
          buffer,
          contentType: result.ContentType || 'application/octet-stream',
        };
      } catch {
        throw new NotFoundException('File not found');
      }
    }

    try {
      const localPath = this.resolveLocalPath(key);
      const buffer = await readFile(localPath);
      const ext = key.split('.').pop()?.toLowerCase();
      const contentType =
        ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'jpg' || ext === 'jpeg'
              ? 'image/jpeg'
              : 'application/octet-stream';
      return { buffer, contentType };
    } catch {
      throw new NotFoundException('File not found');
    }
  }
}
