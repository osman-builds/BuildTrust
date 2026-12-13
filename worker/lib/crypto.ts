import type { SessionPayload } from '../types';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const x = i < aBytes.length ? aBytes[i] : 0;
    const y = i < bBytes.length ? bBytes[i] : 0;
    diff |= x ^ y;
  }
  return diff === 0;
}

export function randomHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  let input: ArrayBuffer;
  if (typeof data === 'string') {
    input = toArrayBuffer(textEncoder.encode(data));
  } else if (data instanceof Uint8Array) {
    input = toArrayBuffer(data);
  } else {
    input = data;
  }
  const digest = await crypto.subtle.digest('SHA-256', input);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(textEncoder.encode(message))
  );
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyHmacSha256Hex(
  secret: string,
  message: string,
  providedHex: string
): Promise<boolean> {
  if (!providedHex || !/^[0-9a-fA-F]{64}$/.test(providedHex)) {
    return false;
  }
  const expected = await hmacSha256Hex(secret, message);
  return constantTimeEqual(expected.toLowerCase(), providedHex.toLowerCase());
}

const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const resolvedSaltHex = saltHex ?? randomHex(16);
  const saltBytes = hexToBytes(resolvedSaltHex);
  if (!saltBytes || saltBytes.length < 8) {
    throw new Error('Invalid password salt');
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256
  );
  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${resolvedSaltHex}$${hashHex}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 500000) {
    return false;
  }
  const saltBytes = hexToBytes(saltHex);
  if (!saltBytes) {
    return false;
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(saltBytes),
      iterations,
    },
    keyMaterial,
    256
  );
  const actualHex = bytesToHex(new Uint8Array(derivedBits));
  return constantTimeEqual(actualHex, expectedHex);
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let b64 = base64Encode(bytes).replaceAll('+', '-').replaceAll('/', '_');
  while (b64.endsWith('=')) {
    b64 = b64.slice(0, -1);
  }
  return b64;
}

function base64UrlDecodeToBytes(input: string): Uint8Array | null {
  try {
    const padded = input.replaceAll('-', '+').replaceAll('_', '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    return base64Decode(padded + '='.repeat(padLen));
  } catch {
    return null;
  }
}

export async function signJwt(
  payload: SessionPayload,
  secret: string
): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncodeBytes(
    textEncoder.encode(JSON.stringify(header))
  );
  const encodedPayload = base64UrlEncodeBytes(
    textEncoder.encode(JSON.stringify(payload))
  );
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(textEncoder.encode(signingInput))
  );
  const encodedSig = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return `${signingInput}.${encodedSig}`;
}

export async function verifyJwt(
  token: string,
  secret: string
): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [encodedHeader, encodedPayload, encodedSig] = parts;

  // Strictly pin JWT header algorithm to HS256 and typ to JWT (reject alg:none or algorithm confusion)
  const headerBytes = base64UrlDecodeToBytes(encodedHeader);
  if (!headerBytes) return null;
  try {
    const header = JSON.parse(textDecoder.decode(headerBytes)) as {
      alg?: unknown;
      typ?: unknown;
    };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') {
      return null;
    }
  } catch {
    return null;
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expectedBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(textEncoder.encode(signingInput))
  );
  const expectedSig = base64UrlEncodeBytes(new Uint8Array(expectedBuf));
  if (!constantTimeEqual(encodedSig, expectedSig)) {
    return null;
  }

  const payloadBytes = base64UrlDecodeToBytes(encodedPayload);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !Number.isSafeInteger(parsed.sub) ||
      parsed.sub <= 0 ||
      typeof parsed.jti !== 'string' ||
      parsed.jti.length < 16 ||
      typeof parsed.iat !== 'number' ||
      parsed.iat > nowSec + 60 ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function deriveCsrfToken(
  sessionId: string,
  secret: string
): Promise<string> {
  return hmacSha256Hex(secret, `csrf:${sessionId}`);
}

export async function verifyCsrfToken(
  sessionId: string,
  providedToken: string,
  secret: string
): Promise<boolean> {
  if (!providedToken) return false;
  const expected = await deriveCsrfToken(sessionId, secret);
  return constantTimeEqual(expected, providedToken);
}

export function base64Encode(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    let chunkStr = '';
    for (const byte of slice) {
      chunkStr += String.fromCodePoint(byte);
    }
    binary += chunkStr;
  }
  return btoa(binary);
}

export function base64Decode(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.codePointAt(i) ?? 0;
  }
  return bytes;
}
