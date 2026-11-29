import * as Sentry from '@sentry/nestjs';

/**
 * Error monitoring. Imported first by main.ts so it loads before the app.
 * Off unless SENTRY_DSN is set (local dev, tests). No request bodies or personal data.
 */
try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on process environment
}

const dsn = process.env['SENTRY_DSN'];
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env['SENTRY_ENVIRONMENT'] ?? process.env['NODE_ENV'] ?? 'development',
    release: process.env['SENTRY_RELEASE'],
    // Registrations carry names and phones: never send bodies, cookies or query strings.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ['user-agent', 'content-type'] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
  });
}
