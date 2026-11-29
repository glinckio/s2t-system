import type { BrowserOptions } from '@sentry/nextjs';

/**
 * Shared Sentry options for browser and server. Monitoring is off unless
 * NEXT_PUBLIC_SENTRY_DSN is set. Forms carry names and phones: no bodies, cookies or queries.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN ?? '';

export const sentryOptions: BrowserOptions = {
  dsn: SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
  tracesSampleRate: 0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
  },
};
