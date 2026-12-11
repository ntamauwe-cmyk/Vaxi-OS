import { NextResponse, type NextRequest } from 'next/server';
import { buildContentSecurityPolicy, buildOfflineContentSecurityPolicy } from './lib/security/csp.mjs';

function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function middleware(request: NextRequest) {
  const isOfflineDocument = request.nextUrl.pathname === '/offline.html';
  const nonce = isOfflineDocument ? undefined : createNonce();
  const connectOrigins = [
    process.env.VAXI_API_BASE,
    process.env.OIDC_ISSUER,
    ...(process.env.OIDC_CONNECT_ORIGINS ?? '').split(',').map((value) => value.trim()),
  ].filter((value): value is string => Boolean(value));
  const policy = nonce
    ? buildContentSecurityPolicy(nonce, process.env.NODE_ENV !== 'production', connectOrigins)
    : buildOfflineContentSecurityPolicy();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', policy);
  if (nonce) requestHeaders.set('x-nonce', nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (request.headers.get('accept')?.includes('text/html')) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
