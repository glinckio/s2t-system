import { type NextRequest, NextResponse } from 'next/server';

/**
 * Optimistic check only: no session marker → login page.
 * Real authorization (and the role check) happens in the API on every request.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has('s2t_session')) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const login = new URL('/login', request.url);
  login.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/admin/:path*', '/scorekeeper/:path*'],
};
