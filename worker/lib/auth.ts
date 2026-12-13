import type { Context, MiddlewareHandler } from 'hono';
import {
  deriveCsrfToken,
  randomHex,
  signJwt,
  verifyCsrfToken,
  verifyJwt,
} from './crypto';
import {
  getSecrets,
  type AppBindings,
  type AuthUser,
  type Env,
  type SessionPayload,
  type UserRole,
} from '../types';

export const SESSION_COOKIE_NAME = 'bt_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      // Ignore malformed percent-encoding instead of crashing with URIError 500
      out[key] = rawVal;
    }
  }
  return out;
}

export function isHttpsRequest(req: Request): boolean {
  try {
    const url = new URL(req.url);
    if (url.protocol === 'https:') return true;
  } catch {
    // ignore
  }
  return req.headers.get('x-forwarded-proto') === 'https';
}

export function shouldUseSecureCookie(env: Env, req: Request): boolean {
  return env.APP_ENV === 'production' || isHttpsRequest(req);
}

export function buildSessionCookie(token: string, isHttps: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(isHttps: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function createSessionForUser(
  user: AuthUser,
  secret: string
): Promise<{ token: string; csrfToken: string; payload: SessionPayload }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    jti: randomHex(16),
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const token = await signJwt(payload, secret);
  const csrfToken = await deriveCsrfToken(payload.jti, secret);
  return { token, csrfToken, payload };
}

export const attachAuthContext: MiddlewareHandler<AppBindings> = async (c, next) => {
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1';
  c.set('requestIp', ip);
  c.set('user', null);
  c.set('session', null);
  c.set('csrfToken', null);

  const cookies = parseCookieHeader(c.req.header('cookie'));
  const authHeader = c.req.header('authorization');
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : null;

  const rawToken = cookies[SESSION_COOKIE_NAME] || bearerToken;
  if (rawToken) {
    const { sessionSecret } = getSecrets(c.env);
    const session = await verifyJwt(rawToken, sessionSecret);
    if (session) {
      const userRow = await c.env.DB.prepare(
        'SELECT id, name, email, role, avatar_url FROM users WHERE id = ?'
      )
        .bind(session.sub)
        .first<AuthUser>();

      if (userRow) {
        const csrfToken = await deriveCsrfToken(session.jti, sessionSecret);
        c.set('user', userRow);
        c.set('session', session);
        c.set('csrfToken', csrfToken);
      }
    }
  }

  await next();
};

export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401);
  }
  await next();
};

export const requireCsrf: MiddlewareHandler<AppBindings> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    await next();
    return;
  }

  const session = c.get('session');
  if (!session) {
    return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401);
  }

  const provided = c.req.header('x-csrf-token') || '';
  const { sessionSecret } = getSecrets(c.env);
  const valid = await verifyCsrfToken(session.jti, provided, sessionSecret);
  if (!valid) {
    return c.json(
      { error: 'Invalid or missing CSRF token', code: 'CSRF_INVALID' },
      403
    );
  }

  await next();
};

export interface ProjectMembership {
  project_id: number;
  user_id: number;
  role: UserRole;
}

/**
 * Mandatory Anti-IDOR Tenant & Role Isolation guard.
 * Queries project_members directly against authenticated user ID.
 */
export async function requireProjectMember(
  c: Context<AppBindings>,
  projectId: number,
  allowedRoles?: UserRole[]
): Promise<
  | { ok: true; membership: ProjectMembership; user: AuthUser }
  | { ok: false; response: Response }
> {
  const user = c.get('user');
  if (!user) {
    return {
      ok: false,
      response: c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401),
    };
  }

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return {
      ok: false,
      response: c.json({ error: 'Invalid project identifier', code: 'BAD_REQUEST' }, 400),
    };
  }

  const membership = await c.env.DB.prepare(
    'SELECT project_id, user_id, role FROM project_members WHERE project_id = ? AND user_id = ?'
  )
    .bind(projectId, user.id)
    .first<ProjectMembership>();

  if (!membership) {
    return {
      ok: false,
      response: c.json(
        {
          error: 'Forbidden: you are not a member of this project',
          code: 'FORBIDDEN_TENANT',
        },
        403
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    return {
      ok: false,
      response: c.json(
        {
          error: `Forbidden: requires role [${allowedRoles.join(', ')}]`,
          code: 'FORBIDDEN_ROLE',
        },
        403
      ),
    };
  }

  return { ok: true, membership, user };
}
