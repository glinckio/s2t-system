import * as Sentry from '@sentry/nextjs';
import { SENTRY_DSN, sentryOptions } from '@/lib/sentry-options';

export function register() {
  if (SENTRY_DSN) Sentry.init(sentryOptions);
}

/** Errors in Server Components, route handlers and proxy.ts. */
export const onRequestError = Sentry.captureRequestError;
