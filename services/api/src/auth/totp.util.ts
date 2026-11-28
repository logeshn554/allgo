import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';

const BACKUP_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes ambiguous 0/O, 1/I

export function base32Encode(buffer: Buffer): string {
  const secret = new OTPAuth.Secret({ buffer: new Uint8Array(buffer).buffer });
  return secret.base32;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, '');
  const secret = OTPAuth.Secret.fromBase32(cleaned);
  return Buffer.from(secret.buffer);
}

export function generateTotpSecret(byteLength = 20): string {
  const secret = new OTPAuth.Secret({ size: byteLength });
  return secret.base32;
}

export function generateTotpCode(
  secret: string,
  timestampMs: number = Date.now(),
  stepSeconds = 30,
  digits = 6,
): string {
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits,
    period: stepSeconds,
    secret: OTPAuth.Secret.fromBase32(
      secret.toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, ''),
    ),
  });
  return totp.generate({ timestamp: timestampMs });
}

export function verifyTotpCode(
  secret: string,
  code: string,
  window = 1,
  timestampMs: number = Date.now(),
  stepSeconds = 30,
): boolean {
  const cleaned = (code || '').trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) {
    return false;
  }

  try {
    const totp = new OTPAuth.TOTP({
      algorithm: 'SHA1',
      digits: 6,
      period: stepSeconds,
      secret: OTPAuth.Secret.fromBase32(
        secret.toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, ''),
      ),
    });
    const delta = totp.validate({
      token: cleaned,
      window,
      timestamp: timestampMs,
    });
    return delta !== null;
  } catch {
    return false;
  }
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || 'AllGo';
  const totp = new OTPAuth.TOTP({
    issuer,
    label: params.accountName,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(
      params.secret.toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, ''),
    ),
  });
  return totp.toString();
}

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    let part1 = '';
    let part2 = '';
    for (let j = 0; j < 4; j++) {
      part1 += BACKUP_CODE_CHARS[crypto.randomInt(0, BACKUP_CODE_CHARS.length)];
      part2 += BACKUP_CODE_CHARS[crypto.randomInt(0, BACKUP_CODE_CHARS.length)];
    }
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

export function normalizeBackupCode(code: string): string {
  return (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashBackupCode(code: string, pepper: string): string {
  const normalized = normalizeBackupCode(code);
  return crypto.createHmac('sha256', pepper).update(normalized).digest('hex');
}

export function verifyAndConsumeBackupCode(
  code: string,
  storedHashes: string[],
  pepper: string,
): { valid: boolean; remainingHashes: string[] } {
  const normalized = normalizeBackupCode(code);
  if (normalized.length < 6 || !Array.isArray(storedHashes) || storedHashes.length === 0) {
    return { valid: false, remainingHashes: storedHashes || [] };
  }

  const incomingHash = crypto.createHmac('sha256', pepper).update(normalized).digest('hex');
  const incomingBuf = Buffer.from(incomingHash, 'utf8');

  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    const targetBuf = Buffer.from(storedHashes[i] || '', 'utf8');
    if (targetBuf.length === incomingBuf.length && crypto.timingSafeEqual(targetBuf, incomingBuf)) {
      matchedIndex = i;
      break;
    }
  }

  if (matchedIndex === -1) {
    return { valid: false, remainingHashes: storedHashes };
  }

  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { valid: true, remainingHashes };
}
