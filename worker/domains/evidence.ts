import {
  base64Decode,
  base64Encode,
  hmacSha256Hex,
  sha256Hex,
  verifyHmacSha256Hex,
} from '../lib/crypto';
import type { Env, EvidenceFileRow } from '../types';

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // 10 MB (R2 mode)
export const MAX_D1_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB (chunked D1 mode)
export const D1_CHUNK_RAW_BYTES = 384 * 1024; // 384 KB raw -> ~512 KB base64 per row (< 1MB D1 ceiling)
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 15 * 60; // 15 minutes

const DANGEROUS_EXTENSIONS = new Set([
  'php',
  'phtml',
  'phar',
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'bash',
  'ps1',
  'js',
  'mjs',
  'cjs',
  'ts',
  'html',
  'htm',
  'xhtml',
  'shtml',
  'svg',
  'svgz',
  'xml',
  'jsp',
  'asp',
  'aspx',
  'py',
  'rb',
  'pl',
  'cgi',
  'hta',
  'vbs',
  'swf',
]);

export interface DetectedFileType {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  canonicalExt: 'jpg' | 'png' | 'webp' | 'pdf';
  allowedExtensions: string[];
}

export class EvidenceValidationError extends Error {
  public readonly statusCode: 400 | 413 | 422;
  public readonly code: string;

  constructor(message: string, statusCode: 400 | 413 | 422, code: string) {
    super(message);
    this.name = 'EvidenceValidationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'site-evidence';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned || 'site-evidence';
}

export function inspectMagicBytes(bytes: Uint8Array): DetectedFileType | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return {
      mimeType: 'image/jpeg',
      canonicalExt: 'jpg',
      allowedExtensions: ['jpg', 'jpeg'],
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return {
      mimeType: 'image/png',
      canonicalExt: 'png',
      allowedExtensions: ['png'],
    };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return {
      mimeType: 'image/webp',
      canonicalExt: 'webp',
      allowedExtensions: ['webp'],
    };
  }

  // PDF: %PDF
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return {
      mimeType: 'application/pdf',
      canonicalExt: 'pdf',
      allowedExtensions: ['pdf'],
    };
  }

  return null;
}

export function validateEvidenceUpload(
  bytes: Uint8Array,
  originalName: string,
  maxBytes = MAX_EVIDENCE_BYTES
): { sanitizedName: string; detected: DetectedFileType } {
  if (bytes.byteLength === 0) {
    throw new EvidenceValidationError('Uploaded file is empty.', 422, 'EMPTY_FILE');
  }

  if (bytes.byteLength > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw new EvidenceValidationError(
      `File exceeds maximum allowed size of ${maxMb} MB.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const sanitizedName = sanitizeFilename(originalName);
  const segments = sanitizedName.toLowerCase().split('.');
  if (segments.length < 2) {
    throw new EvidenceValidationError(
      'File must include an allowed extension (.jpg, .jpeg, .png, .webp, .pdf).',
      422,
      'MISSING_EXTENSION'
    );
  }

  // Reject any dangerous extension anywhere in filename (blocks shell.php.jpg polyglots)
  for (let i = 1; i < segments.length; i++) {
    if (DANGEROUS_EXTENSIONS.has(segments[i])) {
      throw new EvidenceValidationError(
        `Rejected disallowed executable/script extension '.${segments[i]}'.`,
        422,
        'DISALLOWED_EXTENSION'
      );
    }
  }

  const ext = segments[segments.length - 1];

  // Check leading 4 KB for script/HTML/SVG/PHP polyglot markers
  const headText = new TextDecoder('utf-8', { fatal: false, ignoreBOM: false }).decode(
    bytes.subarray(0, Math.min(bytes.length, 4096))
  );
  if (/<\?php|<script[\s>]|<svg[\s>]|<html[\s>]|<!doctype\s+html|#!/i.test(headText)) {
    throw new EvidenceValidationError(
      'Rejected file containing executable, HTML, SVG, or script payload markers.',
      422,
      'MALICIOUS_PAYLOAD'
    );
  }

  const detected = inspectMagicBytes(bytes);
  if (!detected) {
    throw new EvidenceValidationError(
      'Unsupported or invalid file signature (magic bytes must match JPEG, PNG, WebP, or PDF).',
      422,
      'INVALID_MAGIC_BYTES'
    );
  }

  if (!detected.allowedExtensions.includes(ext)) {
    throw new EvidenceValidationError(
      `File extension '.${ext}' does not match detected content type '${detected.mimeType}'.`,
      422,
      'EXTENSION_MIME_MISMATCH'
    );
  }

  // SEC-05: Active PDF inspection — require valid PDF header + %%EOF trailer and block active JS/actions
  if (detected.mimeType === 'application/pdf') {
    const pdfAscii = new TextDecoder('latin1', { fatal: false, ignoreBOM: false }).decode(
      bytes
    );
    if (!/^%PDF-[12]\.\d/.test(pdfAscii) || !pdfAscii.includes('%%EOF')) {
      throw new EvidenceValidationError(
        'Invalid or truncated PDF structure (missing %PDF-1.x/2.x header or %%EOF trailer).',
        422,
        'INVALID_MAGIC_BYTES'
      );
    }
    if (
      /\/JavaScript\b|\/JS\b|\/OpenAction\b|\/AA\b|\/Launch\b|\/RichMedia\b|\/XFA\b/i.test(
        pdfAscii
      )
    ) {
      throw new EvidenceValidationError(
        'Rejected PDF containing active scripting or auto-execution actions (/JavaScript, /OpenAction, /Launch, /XFA).',
        422,
        'MALICIOUS_PAYLOAD'
      );
    }
  }

  return { sanitizedName, detected };
}

export async function storeEvidenceBytes(
  env: Env,
  evidenceId: number,
  storageKey: string,
  bytes: Uint8Array,
  mimeType: string
): Promise<void> {
  if (env.EVIDENCE_BUCKET) {
    await env.EVIDENCE_BUCKET.put(storageKey, bytes, {
      httpMetadata: { contentType: mimeType },
    });
    return;
  }

  // Store in chunked D1 rows (384KB raw -> ~512KB base64 each) to stay safely under D1's ~1MB row/param ceiling
  const statements: D1PreparedStatement[] = [];
  let chunkIndex = 0;
  for (let offset = 0; offset < bytes.byteLength; offset += D1_CHUNK_RAW_BYTES) {
    const slice = bytes.subarray(
      offset,
      Math.min(offset + D1_CHUNK_RAW_BYTES, bytes.byteLength)
    );
    statements.push(
      env.DB.prepare(
        'INSERT OR REPLACE INTO evidence_blob_chunks (evidence_id, chunk_index, content_base64) VALUES (?, ?, ?)'
      ).bind(evidenceId, chunkIndex, base64Encode(slice))
    );
    chunkIndex++;
  }

  if (statements.length > 0) {
    await env.DB.batch(statements);
  }
}

export async function readEvidenceBytes(
  env: Env,
  evidence: EvidenceFileRow
): Promise<Uint8Array | null> {
  if (env.EVIDENCE_BUCKET) {
    const obj = await env.EVIDENCE_BUCKET.get(evidence.storage_key);
    if (obj) {
      return new Uint8Array(await obj.arrayBuffer());
    }
  }

  // Prefer chunked D1 blob storage
  const { results: chunkRows } = await env.DB.prepare(
    'SELECT content_base64 FROM evidence_blob_chunks WHERE evidence_id = ? ORDER BY chunk_index ASC'
  )
    .bind(evidence.id)
    .all<{ content_base64: string }>();

  if (chunkRows.length > 0) {
    const decodedChunks = chunkRows.map((row) => base64Decode(row.content_base64));
    const totalLength = decodedChunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of decodedChunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  // Fallback for legacy single-row evidence_blobs
  const blobRow = await env.DB.prepare(
    'SELECT content_base64 FROM evidence_blobs WHERE evidence_id = ?'
  )
    .bind(evidence.id)
    .first<{ content_base64: string }>();

  if (blobRow && blobRow.content_base64) {
    return base64Decode(blobRow.content_base64);
  }

  return null;
}

export async function computeEvidenceSha256(bytes: Uint8Array): Promise<string> {
  return sha256Hex(bytes);
}

export async function createSignedEvidenceUrl(
  evidenceId: number,
  secret: string,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<{ url: string; expiresAt: number }> {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacSha256Hex(secret, `evidence:${evidenceId}:${expiresAt}`);
  return {
    url: `/api/v1/evidence/${evidenceId}/file?exp=${expiresAt}&sig=${sig}`,
    expiresAt,
  };
}

export async function verifySignedEvidenceParams(
  evidenceId: number,
  expParam: string | undefined,
  sigParam: string | undefined,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<{ valid: boolean; reason?: string }> {
  if (!expParam || !sigParam) {
    return { valid: false, reason: 'Missing signed URL signature or expiration' };
  }
  const exp = Number(expParam);
  if (!Number.isInteger(exp) || exp <= 0) {
    return { valid: false, reason: 'Invalid expiration timestamp' };
  }
  if (nowSec > exp) {
    return { valid: false, reason: 'Signed evidence URL has expired' };
  }
  const ok = await verifyHmacSha256Hex(
    secret,
    `evidence:${evidenceId}:${exp}`,
    sigParam
  );
  if (!ok) {
    return { valid: false, reason: 'Invalid signed evidence URL signature' };
  }
  return { valid: true };
}
