import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

/** API origin seen by the Next server (never exposed to the browser). */
const apiUrl = (process.env.API_URL ?? 'http://localhost:3333').replace(/\/+$/, '');

/**
 * Baseline security headers for every page. No CSP yet: Turnstile and Next inline
 * scripts need a nonce setup (tracked for later).
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  /** Browser e2e builds into its own folder so it never clashes with `next dev` / `next build`. */
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  /** Docker image ships only the traced files (monorepo root, so workspace packages are included). */
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  /**
   * Browser calls same-origin /api/*; Next forwards to the API. Keeps auth cookies
   * first-party in production (web and API on different domains).
   * WebSockets connect straight to the API (NEXT_PUBLIC_SOCKET_URL).
   */
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
