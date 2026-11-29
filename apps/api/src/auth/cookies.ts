import type { CookieOptions, Response } from 'express';
import type { Env } from '../config/env.js';
import type { IssuedTokens } from './auth.service.js';

export const ACCESS_COOKIE = 's2t_access';
export const REFRESH_COOKIE = 's2t_refresh';
/**
 * Session marker (no secret inside): lets the web proxy redirect to login without
 * an API call. Lives as long as the refresh token. Real auth is always the API.
 */
export const SESSION_COOKIE = 's2t_session';
/** Refresh cookie is only sent to auth endpoints. */
export const REFRESH_COOKIE_PATH = '/api/auth';

function base(env: Env): CookieOptions {
  return { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict' };
}

export function setAuthCookies(res: Response, tokens: IssuedTokens, env: Env): void {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...base(env),
    path: '/',
    maxAge: env.JWT_ACCESS_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(env),
    path: REFRESH_COOKIE_PATH,
    expires: tokens.refreshExpiresAt,
  });
  res.cookie(SESSION_COOKIE, '1', {
    ...base(env),
    sameSite: 'lax',
    path: '/',
    expires: tokens.refreshExpiresAt,
  });
}

export function clearAuthCookies(res: Response, env: Env): void {
  res.clearCookie(ACCESS_COOKIE, { ...base(env), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(env), path: REFRESH_COOKIE_PATH });
  res.clearCookie(SESSION_COOKIE, { ...base(env), sameSite: 'lax', path: '/' });
}
