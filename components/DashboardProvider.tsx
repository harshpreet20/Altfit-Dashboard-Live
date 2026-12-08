'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RangeKey, SnapshotData, SnapshotResponse } from '@/lib/types';

type Ok = Extract<SnapshotResponse, { ok: true }>;
type Err = Extract<SnapshotResponse, { ok: false }>;

interface Ctx {
  /** Last successful response (kept while refetching or after a failed refresh). */
  snap: Ok | null;
  data: SnapshotData | null;
  error: Err | null;
  loading: boolean;
  refetching: boolean;
  range: RangeKey;
  setRange: (r: RangeKey) => void;
  live: boolean;
  setLive: (v: boolean) => void;
  refresh: () => void;
  lastSuccessAt: number | null;
  drill: string | null;
  openDrill: (kpiId: string | null) => void;
}

const DashboardContext = createContext<Ctx | null>(null);

const POLL_MS = 30_000; // API docs: poll every 15-30s; server caches for 15s.
const RANGE_KEYS: RangeKey[] = ['today', '7d', '14d', '30d'];

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<Ok | null>(null);
  const [error, setError] = useState<Err | null>(null);
  const [loading, setLoading] = useState(true);
  const [refetching, setRefetching] = useState(false);
  const [range, setRangeState] = useState<RangeKey>('7d');
  const [live, setLive] = useState(true);
  const [lastSuccessAt, setLastSuccessAt] = useState<number | null>(null);
  const [drill, setDrill] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);

  // Restore range from URL (?range=) or localStorage.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('range') as RangeKey | null;
    const stored = window.localStorage.getItem('altfit.range') as RangeKey | null;
    const pick = [fromUrl, stored].find((r): r is RangeKey => !!r && RANGE_KEYS.includes(r));
    if (pick) setRangeState(pick);
  }, []);

  const setRange = useCallback((r: RangeKey) => {
    setRangeState(r);
    window.localStorage.setItem('altfit.range', r);
    const url = new URL(window.location.href);
    url.searchParams.set('range', r);
    window.history.replaceState(null, '', url);
  }, []);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setRefetching(true);
    try {
      const res = await fetch('/api/snapshot', { cache: 'no-store', credentials: 'same-origin' });
      let body: SnapshotResponse;
      try {
        body = (await res.json()) as SnapshotResponse;
      } catch {
        body = { ok: false, code: 'bad_response', message: `Dashboard server returned ${res.status}.` };
      }
      if (body.ok) {
        setSnap(body);
        setError(null);
        setLastSuccessAt(Date.now());
      } else {
        setError(body);
      }
    } catch {
      setError({ ok: false, code: 'network', message: 'Could not reach the dashboard server. Check your connection.' });
    } finally {
      inflight.current = false;
      setRefetching(false);
      setLoading(false);
    }
  }, []);

  // Poll while live and the tab is visible.
  useEffect(() => {
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      if (!live) return;
      timer.current = setTimeout(async () => {
        if (document.visibilityState === 'visible') await load();
        schedule();
      }, POLL_MS);
    };
    schedule();
    const onVis = () => {
      if (document.visibilityState === 'visible' && live && lastSuccessAt && Date.now() - lastSuccessAt > POLL_MS) load();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [live, load, lastSuccessAt]);

  useEffect(() => {
    load();
  }, [load]);

  const value = useMemo<Ctx>(
    () => ({
      snap,
      data: snap?.data ?? null,
      error,
      loading,
      refetching,
      range,
      setRange,
      live,
      setLive,
      refresh: load,
      lastSuccessAt,
      drill,
      openDrill: setDrill,
    }),
    [snap, error, loading, refetching, range, setRange, live, load, lastSuccessAt, drill],
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): Ctx {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used inside DashboardProvider');
  return ctx;
}
