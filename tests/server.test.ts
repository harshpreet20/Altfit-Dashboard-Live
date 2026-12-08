import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseUsers, resolveRole } from '@/lib/auth';
import { stripPeople } from '@/lib/permissions';
import { toCsv } from '@/lib/export';
import { __resetUpstreamCache, detectScope, getSnapshot } from '@/lib/upstream';
import { fixture } from './fixture';
import { pollDelayMs } from '@/components/DashboardProvider';

const basic = (u: string, p: string) => `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}`;

describe('auth', () => {
  const users = parseUsers('owner:s3cret:with:colons:admin, ops:pw:viewer, bad, :x:admin');
  it('parses user:password:role, allowing colons in the password', () => {
    expect(users.map((u) => [u.user, u.role])).toEqual([['owner', 'admin'], ['ops', 'viewer']]);
  });
  it('resolves roles and rejects bad credentials', () => {
    expect(resolveRole(basic('owner', 's3cret:with:colons'), users)).toEqual({ ok: true, role: 'admin', user: 'owner' });
    expect(resolveRole(basic('ops', 'pw'), users)).toMatchObject({ ok: true, role: 'viewer' });
    expect(resolveRole(basic('ops', 'nope'), users)).toEqual({ ok: false });
    expect(resolveRole(null, users)).toEqual({ ok: false });
    expect(resolveRole('Bearer x', users)).toEqual({ ok: false });
  });
  it('is open as viewer when no users are configured', () => {
    expect(resolveRole(null, [])).toEqual({ ok: true, role: 'viewer', user: null });
  });
});

describe('permissions', () => {
  it('strips every people-level field', () => {
    const d = fixture({ registrations_today: [], messaged_today: [], pushed_today: [], conversation_feed: [] });
    const out = stripPeople(d);
    expect(out).not.toHaveProperty('messaged_today');
    expect(out).not.toHaveProperty('registrations_today');
    expect(out).not.toHaveProperty('pushed_today');
    expect(out).not.toHaveProperty('conversation_feed');
    expect(out.platform).toBe(d.platform);
  });
});

describe('csv', () => {
  it('quotes and neutralises formulas', () => {
    expect(toCsv(['a', 'b'], [['=SUM(A1)', 'x,"y"'], [-5, null]])).toBe('a,b\r\n\'=SUM(A1),"x,""y"""\r\n-5,');
  });
});

describe('upstream client', () => {
  const KEY = 'afd_' + 'a'.repeat(48);
  beforeEach(() => {
    __resetUpstreamCache();
    process.env.ALTFIT_DASHBOARD_KEY = KEY;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.ALTFIT_DASHBOARD_KEY;
  });

  it('reports a missing key without calling the API', async () => {
    delete process.env.ALTFIT_DASHBOARD_KEY;
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await getSnapshot()).toMatchObject({ ok: false, code: 'not_configured' });
    expect(f).not.toHaveBeenCalled();
  });

  it('sends the bearer key, caches, and dedupes concurrent calls', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ scope: 'summary', refresh_seconds: 15, data: fixture() }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const [a, b] = await Promise.all([getSnapshot(), getSnapshot()]);
    expect(a.ok && b.ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    const c = await getSnapshot();
    expect(c).toMatchObject({ ok: true, cached: true });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('maps 401 and 429', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    expect(await getSnapshot()).toMatchObject({ ok: false, code: 'unauthorized' });
    __resetUpstreamCache();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429, headers: { 'retry-after': '12' } })));
    expect(await getSnapshot()).toMatchObject({ ok: false, code: 'rate_limited', retryAfterSeconds: 12 });
  });

  it('does not call upstream again inside the Retry-After window', async () => {
    const f = vi.fn(async () => new Response('', { status: 429, headers: { 'retry-after': '12' } }));
    vi.stubGlobal('fetch', f);
    await getSnapshot();
    const second = await getSnapshot();
    expect(second).toMatchObject({ ok: false, code: 'rate_limited' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('maps 503 to upstream_unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    expect(await getSnapshot()).toMatchObject({ ok: false, code: 'upstream_unavailable' });
  });

  it('rejects a malformed payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ hello: 1 }), { status: 200 })));
    expect(await getSnapshot()).toMatchObject({ ok: false, code: 'bad_response' });
  });

  it('serves the last good snapshot as stale when a refresh fails', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ scope: 'people', refresh_seconds: 15, data: fixture() }), { status: 200 })));
    await getSnapshot();
    vi.setSystemTime(Date.now() + 20_000);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    expect(await getSnapshot()).toMatchObject({ ok: true, stale: true, scope: 'people' });
    vi.useRealTimers();
  });
});

describe('poll cadence', () => {
  it('stays inside the documented 15-30s window and honours Retry-After', () => {
    expect(pollDelayMs(15)).toBe(20_000);
    expect(pollDelayMs(5)).toBe(15_000);
    expect(pollDelayMs(120)).toBe(30_000);
    expect(pollDelayMs(undefined)).toBe(20_000);
    expect(pollDelayMs(undefined, 45)).toBe(45_000);
  });
});

describe('people access detection', () => {
  const KEY_A = 'afd_' + 'a'.repeat(48);
  const KEY_B = 'afd_' + 'c'.repeat(48);
  const ok = (env: object) => new Response(JSON.stringify({ refresh_seconds: 15, ...env, data: fixture() }), { status: 200 });
  beforeEach(() => __resetUpstreamCache());
  afterEach(() => vi.unstubAllGlobals());

  it('accepts access.people === true or scope === "people"', () => {
    expect(detectScope({ access: { people: true } } as never)).toBe('people');
    expect(detectScope({ scope: 'people' } as never)).toBe('people');
    expect(detectScope({ scope: 'summary', access: { people: false } } as never)).toBe('summary');
    expect(detectScope({} as never)).toBe('summary');
  });

  it('accepts an envelope that has access but no scope field', async () => {
    process.env.ALTFIT_DASHBOARD_KEY = KEY_A;
    vi.stubGlobal('fetch', vi.fn(async () => ok({ access: { people: true } })));
    expect(await getSnapshot()).toMatchObject({ ok: true, scope: 'people' });
  });

  it('does not reuse a cached response after the key changes, and re-reads scope', async () => {
    process.env.ALTFIT_DASHBOARD_KEY = KEY_A;
    const f = vi.fn(async () => ok({ scope: 'summary' }));
    vi.stubGlobal('fetch', f);
    expect(await getSnapshot()).toMatchObject({ scope: 'summary' });
    process.env.ALTFIT_DASHBOARD_KEY = KEY_B;
    f.mockImplementation(async () => ok({ access: { people: true } }));
    expect(await getSnapshot()).toMatchObject({ scope: 'people', cached: false });
    expect(f).toHaveBeenCalledTimes(2);
    const init = (f.mock.calls[1] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY_B}`);
  });

  it('does not carry a rate-limit window over to a new key', async () => {
    process.env.ALTFIT_DASHBOARD_KEY = KEY_A;
    const f = vi.fn(async () => new Response('', { status: 429, headers: { 'retry-after': '60' } }));
    vi.stubGlobal('fetch', f);
    await getSnapshot();
    process.env.ALTFIT_DASHBOARD_KEY = KEY_B;
    f.mockImplementation(async () => ok({ scope: 'people' }));
    expect(await getSnapshot()).toMatchObject({ ok: true, scope: 'people' });
  });

  it('keeps an empty messaged_today as an empty array (nobody messaged yet), not missing', async () => {
    process.env.ALTFIT_DASHBOARD_KEY = KEY_A;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access: { people: true }, refresh_seconds: 15, data: { ...fixture(), messaged_today: [] } }), { status: 200 })));
    const r = await getSnapshot();
    expect(r.ok && r.data.messaged_today).toEqual([]);
  });
});
