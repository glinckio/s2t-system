import type { NextConfig } from 'next';

/** API origin seen by the Next server (never exposed to the browser). */
const apiUrl = (process.env.API_URL ?? 'http://localhost:3333').replace(/\/+$/, '');

const nextConfig: NextConfig = {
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
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
