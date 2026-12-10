import { NextResponse, type NextRequest } from 'next/server';
import { authEnabled, resolveRole } from '@/lib/auth';
import { getSnapshot } from '@/lib/upstream';
import { inventory, shapeForCaller } from '@/lib/schema';
import type { SnapshotResponse } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, number> = {
  not_configured: 503,
  unauthorized: 502,
  rate_limited: 429,
  upstream_unavailable: 503,
  bad_response: 502,
  network: 504,
};

export async function GET(request: NextRequest) {
  const auth = resolveRole(request.headers.get('authorization'));
  if (!auth.ok) {
    return NextResponse.json({ ok: false, code: 'unauthorized', message: 'Sign in required.' } satisfies SnapshotResponse, {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="AltFit Intelligence"' },
    });
  }

  const result = await getSnapshot();
  const headers = { 'Cache-Control': 'private, no-store' };

  if (!result.ok) {
    const body: SnapshotResponse = {
      ok: false,
      code: result.code,
      message: result.message,
      retryAfterSeconds: result.retryAfterSeconds,
    };
    const errHeaders: Record<string, string> = result.retryAfterSeconds ? { ...headers, 'Retry-After': String(result.retryAfterSeconds) } : headers;
    return NextResponse.json(body, { status: STATUS[result.code] ?? 500, headers: errHeaders });
  }

  // Scope is re-read from every upstream response (lib/upstream detectScope); role comes from DASHBOARD_USERS.
  const peopleVisible = auth.role === 'admin' && result.scope === 'people';
  const peopleBlockedBy = peopleVisible ? null : result.scope !== 'people' ? 'key_scope' : !authEnabled() ? 'no_auth' : 'role';
  const body: SnapshotResponse = {
    ok: true,
    role: auth.role,
    keyScope: result.scope,
    peopleVisible,
    peopleBlockedBy,
    inventory: inventory(result.envelopeKeys, result.data as unknown as Record<string, unknown>),
    fetchedAt: new Date(result.fetchedAt).toISOString(),
    upstreamLatencyMs: result.latencyMs,
    cached: result.cached,
    stale: result.stale === true,
    refreshSeconds: result.refreshSeconds,
    data: shapeForCaller(result.data, peopleVisible),
  };
  return NextResponse.json(body, { headers });
}
