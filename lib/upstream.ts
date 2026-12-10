import { createHash } from 'node:crypto';
import type { SnapshotData, UpstreamEnvelope, Scope } from './types';

// Server-only client for the AltFit Dashboard API.
// - The key never leaves the server.
// - One upstream call per TTL per server instance regardless of how many
//   browsers poll (cache + in-flight dedupe), well under the 120 req/min key limit.
// - On upstream failure we keep serving the last good snapshot (marked stale)
//   rather than blanking the dashboard.

const DEFAULT_URL = 'https://www.altfit.org/api/dashboard/v1';
const TIMEOUT_MS = 10_000;

export type UpstreamResult =
  | {
      ok: true;
      scope: Scope;
      envelopeKeys: string[];
      refreshSeconds: number;
      data: SnapshotData;
      fetchedAt: number;
      latencyMs: number;
      cached: boolean;
    }
  | {
      ok: false;
      code: 'not_configured' | 'unauthorized' | 'rate_limited' | 'upstream_unavailable' | 'bad_response' | 'network';
      message: string;
      retryAfterSeconds?: number;
    };

interface CacheEntry {
  /** Fingerprint of the key + URL that produced this entry; a key change invalidates it. */
  keyId: string;
  scope: Scope;
  envelopeKeys: string[];
  refreshSeconds: number;
  data: SnapshotData;
  fetchedAt: number;
  latencyMs: number;
}

let cache: CacheEntry | null = null;
let inflight: { keyId: string; promise: Promise<UpstreamResult> } | null = null;
let backoffUntil = 0;
let backoffKeyId = '';

function keyFingerprint(): string {
  const key = process.env.ALTFIT_DASHBOARD_KEY ?? '';
  const url = process.env.ALTFIT_DASHBOARD_URL || DEFAULT_URL;
  return createHash('sha256').update(`${url}\n${key}`).digest('hex').slice(0, 16);
}

/** People access is signalled by access.people === true or scope === 'people'. Re-read on every fetch. */
export function detectScope(body: UpstreamEnvelope): Scope {
  return body.access?.people === true || body.scope === 'people' ? 'people' : 'summary';
}

export function isConfigured(): boolean {
  return /^afd_[0-9a-f]{48}$/i.test(process.env.ALTFIT_DASHBOARD_KEY ?? '');
}

function looksLikeSnapshot(x: unknown): x is UpstreamEnvelope {
  if (!x || typeof x !== 'object') return false;
  const env = x as Partial<UpstreamEnvelope>;
  return !!env.data && typeof env.data === 'object' && Array.isArray((env.data as SnapshotData).series_14d);
}

async function fetchUpstream(keyId: string): Promise<UpstreamResult> {
  const key = process.env.ALTFIT_DASHBOARD_KEY;
  const url = process.env.ALTFIT_DASHBOARD_URL || DEFAULT_URL;
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    return {
      ok: false,
      code: 'network',
      message: err instanceof Error && err.name === 'TimeoutError' ? 'AltFit API timed out after 10s.' : 'Could not reach the AltFit API.',
    };
  }
  const latencyMs = Date.now() - started;

  if (res.status === 401) {
    return { ok: false, code: 'unauthorized', message: 'The Dashboard API key was rejected (revoked or invalid). Issue a new key in AltFit Admin > Channels > Dashboard API.' };
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get('retry-after')) || 30;
    backoffUntil = Date.now() + retry * 1000;
    backoffKeyId = keyId;
    return { ok: false, code: 'rate_limited', message: 'AltFit API rate limit reached.', retryAfterSeconds: retry };
  }
  if (!res.ok) {
    return { ok: false, code: 'upstream_unavailable', message: `AltFit API returned ${res.status}. It usually recovers within a minute.` };
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { ok: false, code: 'bad_response', message: 'AltFit API returned a response that is not JSON.' };
  }
  if (!looksLikeSnapshot(body)) {
    return { ok: false, code: 'bad_response', message: 'AltFit API response did not match the expected snapshot shape.' };
  }

  cache = {
    keyId,
    scope: detectScope(body),
    envelopeKeys: Object.keys(body),
    refreshSeconds: Math.max(15, Number(body.refresh_seconds) || 15),
    data: body.data,
    fetchedAt: Date.now(),
    latencyMs,
  };
  return { ok: true, ...strip(cache), cached: false };
}

function strip(c: CacheEntry) {
  const { keyId: _k, ...rest } = c;
  return rest;
}

// The upstream itself caches for 15s, so there is no point in a "force" bypass.
export async function getSnapshot(): Promise<UpstreamResult & { stale?: boolean }> {
  if (!isConfigured()) {
    return {
      ok: false,
      code: 'not_configured',
      message: 'ALTFIT_DASHBOARD_KEY is not set on the server (expected afd_ followed by 48 hex characters).',
    };
  }
  const keyId = keyFingerprint();
  // Never reuse a response, rate-limit window or in-flight call made with a different key.
  if (cache && cache.keyId !== keyId) cache = null;
  if (backoffKeyId !== keyId) backoffUntil = 0;
  const now = Date.now();
  const fresh = cache && now - cache.fetchedAt < cache.refreshSeconds * 1000;
  if (cache && (fresh || now < backoffUntil)) {
    return { ok: true, ...strip(cache), cached: true };
  }
  if (now < backoffUntil) {
    // Honour Retry-After even with nothing cached: do not call upstream again yet.
    return { ok: false, code: 'rate_limited', message: 'AltFit API rate limit reached.', retryAfterSeconds: Math.ceil((backoffUntil - now) / 1000) };
  }
  if (!inflight || inflight.keyId !== keyId) {
    const promise = fetchUpstream(keyId).finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
    inflight = { keyId, promise };
  }
  const result = await inflight.promise;
  if (!result.ok && cache && cache.keyId === keyId && result.code !== 'unauthorized') {
    // Serve last good data, flagged stale, so a transient blip does not blank the screen.
    return { ok: true, ...strip(cache), cached: true, stale: true };
  }
  return result;
}

/** Test hook. */
export function __resetUpstreamCache() {
  cache = null;
  inflight = null;
  backoffUntil = 0;
  backoffKeyId = '';
}
