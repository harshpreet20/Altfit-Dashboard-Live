import { NextResponse, type NextRequest } from 'next/server';
import { resolveRole } from './lib/auth';

// Gate every page and API call behind HTTP Basic auth when DASHBOARD_USERS is set.
// /api/snapshot re-resolves the role itself; it never trusts a header set here.
export function proxy(request: NextRequest) {
  const result = resolveRole(request.headers.get('authorization'));
  if (result.ok) return NextResponse.next();
  return new NextResponse('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="AltFit Intelligence", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
};
