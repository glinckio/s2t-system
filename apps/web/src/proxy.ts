import { type NextRequest, NextResponse } from 'next/server';

/**
 * Optimistic check only: no session marker → login page.
 * Real authorization happens in the API on every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === '/admin/login') return NextResponse.next();
  if (request.cookies.has('s2t_session')) return NextResponse.next();

  const login = new URL('/admin/login', request.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/admin/:path*'],
};
