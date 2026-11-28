const UUID_DASHED_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_32_RE = /^[0-9a-f]{32}$/i;

const K1 = [0x9e, 0x37, 0x79, 0xb9, 0x7f, 0x4a, 0x7c, 0x15];
const K2 = [0x51, 0x7c, 0xc1, 0xb7, 0x27, 0x22, 0x0a, 0x95];
const K3 = [0xbf, 0x58, 0x47, 0x6d, 0x1c, 0xe4, 0xe5, 0xb9];
const PERM = [11, 4, 15, 2, 9, 0, 13, 6, 3, 14, 7, 1, 10, 5, 12, 8];

function feistelF(half: Uint8Array, key: number[]): Uint8Array {
  const out = new Uint8Array(8);
  let acc = 0x6b;
  for (let i = 0; i < 8; i++) {
    acc = (acc * 33 + half[i]! + key[i]!) & 0xff;
  }
  for (let i = 0; i < 8; i++) {
    const v = (half[(i + 3) % 8]! ^ key[i]! ^ acc) & 0xff;
    out[i] = ((v << 3) | (v >>> 5)) & 0xff;
  }
  return out;
}

function uuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, '').toLowerCase();
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

function hexToUuid(hex: string): string {
  const h = hex.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/**
 * Encodes an internal UUID into a deterministic 32-char opaque hex token
 * so internal sequential/seeded UUIDs are not exposed directly in URLs.
 */
export function encodeStoreRef(id: string): string {
  const trimmed = id.trim();
  if (!UUID_DASHED_RE.test(trimmed)) return trimmed;

  const bytes = uuidToBytes(trimmed);
  const L = bytes.slice(0, 8);
  const R = bytes.slice(8, 16);

  const f1 = feistelF(R, K1);
  for (let i = 0; i < 8; i++) L[i] = L[i]! ^ f1[i]!;

  const f2 = feistelF(L, K2);
  for (let i = 0; i < 8; i++) R[i] = R[i]! ^ f2[i]!;

  const f3 = feistelF(R, K3);
  for (let i = 0; i < 8; i++) L[i] = L[i]! ^ f3[i]!;

  const combined = new Uint8Array(16);
  combined.set(L, 0);
  combined.set(R, 8);

  const permuted = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    permuted[i] = combined[PERM[i]!]!;
  }
  return bytesToHex(permuted);
}

/**
 * Decodes an opaque 32-char hex token back to its canonical UUID.
 * Also accepts raw dashed UUIDs unchanged for backward compatibility.
 */
export function decodeStoreRef(ref: string): string {
  const trimmed = decodeURIComponent(ref).trim();
  if (UUID_DASHED_RE.test(trimmed)) return trimmed.toLowerCase();
  if (!HEX_32_RE.test(trimmed)) return trimmed;

  const permuted = uuidToBytes(trimmed);
  const combined = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    combined[PERM[i]!] = permuted[i]!;
  }

  const L = combined.slice(0, 8);
  const R = combined.slice(8, 16);

  const f3 = feistelF(R, K3);
  for (let i = 0; i < 8; i++) L[i] = L[i]! ^ f3[i]!;

  const f2 = feistelF(L, K2);
  for (let i = 0; i < 8; i++) R[i] = R[i]! ^ f2[i]!;

  const f1 = feistelF(R, K1);
  for (let i = 0; i < 8; i++) L[i] = L[i]! ^ f1[i]!;

  const out = new Uint8Array(16);
  out.set(L, 0);
  out.set(R, 8);
  return hexToUuid(bytesToHex(out));
}

export function isRawUuid(value: string): boolean {
  return UUID_DASHED_RE.test(value.trim());
}

/**
 * Builds a storefront URL with opaque hashed outlet & optional item references.
 */
export function storeHref(outletId: string, itemId?: string | null): string {
  const base = `/store/${encodeURIComponent(encodeStoreRef(outletId))}`;
  if (!itemId) return base;
  return `${base}?item=${encodeURIComponent(encodeStoreRef(itemId))}`;
}
