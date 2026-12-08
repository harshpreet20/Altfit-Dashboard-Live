'use client';

import { useEffect, useState } from 'react';
import { useDashboard } from './DashboardProvider';
import { rangeDays, sortedSeries, type SeriesKey } from '@/lib/metrics';
import type { CsvValue } from '@/lib/export';

/** The 14-day series plus where the selected range starts, for chart highlighting. */
export function useSeries() {
  const { data, range } = useDashboard();
  const s = data ? sortedSeries(data) : [];
  const days = s.map((d) => d.day);
  const inRange = data ? rangeDays(data, range).length : 0;
  const highlightFrom = range === '30d' || range === '14d' ? undefined : Math.max(0, days.length - inRange);
  const values = (k: SeriesKey) => s.map((d) => Number(d[k]) || 0);
  const table = (cols: { key: SeriesKey; label: string }[]) => ({
    headers: ['Day (IST)', ...cols.map((c) => c.label)],
    rows: s.map((d) => [d.day, ...cols.map((c) => Number(d[c.key]) || 0)] as CsvValue[]),
    numeric: [false, ...cols.map(() => true)],
  });
  // Previous-period offset for compare mode: yesterday for today, the prior week for 7 days.
  const compareShift = range === 'today' ? 1 : range === '7d' ? 7 : null;
  return { days, values, highlightFrom, compareShift, table, series: s };
}

/** Read and keep a query-string parameter (e.g. ?q= from global search). */
export function useQueryParam(name: string): [string, (v: string) => void] {
  const [v, setV] = useState('');
  useEffect(() => {
    setV(new URLSearchParams(window.location.search).get(name) ?? '');
  }, [name]);
  return [v, setV];
}
