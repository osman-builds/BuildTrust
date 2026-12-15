import type { MiddlewareHandler } from 'hono';
import type { AppBindings } from '../types';

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const DOCS_CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export const securityHeaders: MiddlewareHandler<AppBindings> = async (c, next) => {
  const startMs = Date.now();
  const requestId = c.req.header('cf-ray') || crypto.randomUUID();

  await next();

  const durMs = Math.max(0, Date.now() - startMs);

  // Never overwrite a stricter route-specific CSP (e.g. `default-src 'none'; sandbox` on evidence downloads)
  if (!c.res.headers.has('Content-Security-Policy')) {
    const isDocs = c.req.path.startsWith('/docs');
    c.header('Content-Security-Policy', isDocs ? DOCS_CSP_POLICY : CSP_POLICY);
  }
  c.header(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
  c.header('X-Permitted-Cross-Domain-Policies', 'none');
  c.header('X-Request-Id', requestId);
  c.header('Server-Timing', `edge;dur=${durMs}`);
  if (c.req.path.startsWith('/api/')) {
    c.header('X-Robots-Tag', 'noindex, nofollow');
  }
};

export interface RateLimitOptions {
  bucket: string;
  maxRequests: number;
  windowSeconds: number;
  keyByUser?: boolean;
}

/**
 * Atomic fixed-window rate limiter persisted in D1 `rate_limits` table.
 * Uses a single atomic UPSERT ... RETURNING to prevent concurrent burst races.
 * Returns HTTP 429 + Retry-After when exceeded.
 */
export function rateLimit(opts: RateLimitOptions): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const ip = c.get('requestIp') || '127.0.0.1';
    const user = c.get('user');
    const subject = opts.keyByUser && user ? `u:${user.id}` : `ip:${ip}`;
    const bucketKey = `${opts.bucket}:${subject}`;
    const nowSec = Math.floor(Date.now() / 1000);

    const row = await c.env.DB.prepare(
      `INSERT INTO rate_limits (bucket_key, count, window_start)
       VALUES (?, 1, ?)
       ON CONFLICT(bucket_key) DO UPDATE SET
         count = CASE
           WHEN excluded.window_start - rate_limits.window_start >= ? THEN 1
           ELSE rate_limits.count + 1
         END,
         window_start = CASE
           WHEN excluded.window_start - rate_limits.window_start >= ? THEN excluded.window_start
           ELSE rate_limits.window_start
         END
       RETURNING count, window_start`
    )
      .bind(bucketKey, nowSec, opts.windowSeconds, opts.windowSeconds)
      .first<{ count: number; window_start: number }>();

    const currentCount = row?.count ?? 1;
    const windowStart = row?.window_start ?? nowSec;

    if (currentCount > opts.maxRequests) {
      const retryAfter = Math.max(
        1,
        opts.windowSeconds - (nowSec - windowStart)
      );
      c.header('Retry-After', String(retryAfter));
      c.header('X-RateLimit-Limit', String(opts.maxRequests));
      c.header('X-RateLimit-Remaining', '0');
      return c.json(
        {
          error: 'Too many requests. Please slow down and try again shortly.',
          code: 'RATE_LIMITED',
          retry_after_seconds: retryAfter,
        },
        429
      );
    }

    c.header('X-RateLimit-Limit', String(opts.maxRequests));
    c.header(
      'X-RateLimit-Remaining',
      String(Math.max(0, opts.maxRequests - currentCount))
    );
    await next();
  };
}
