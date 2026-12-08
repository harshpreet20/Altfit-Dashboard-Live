'use client';

import { useEffect, useRef, useState } from 'react';
import { useDashboard } from './DashboardProvider';
import { useInteraction } from './Interaction';
import { Delta } from './ui';
import { IconX } from './icons';
import { fmt, fmtDay, type Unit } from '@/lib/format';
import { sortedSeries, type SeriesKey } from '@/lib/metrics';

const ROWS: { key: SeriesKey; label: string; unit: Unit }[] = [
  { key: 'registrations', label: 'Game registrations', unit: 'int' },
  { key: 'revenue', label: 'Revenue', unit: 'inr' },
  { key: 'new_people', label: 'New sign-ups', unit: 'int' },
  { key: 'messages_sent', label: 'Messages sent', unit: 'int' },
  { key: 'messages_in', label: 'Replies received', unit: 'int' },
  { key: 'reached', label: 'Reached by outreach', unit: 'int' },
  { key: 'booked_after_reach', label: 'Booked after outreach', unit: 'int' },
];

/** Slide-over with every daily metric for the pinned day, against the 14-day average. */
export function DayPanel() {
  const { data } = useDashboard();
  const { pinnedDay, setPinnedDay } = useInteraction();
  const closeRef = useRef<HTMLButtonElement>(null);
  const series = data ? sortedSeries(data) : [];
  const idx = pinnedDay ? series.findIndex((d) => d.day === pinnedDay) : -1;

  useEffect(() => {
    if (!pinnedDay) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPinnedDay(null);
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft' && idx > 0) setPinnedDay(series[idx - 1].day);
      if (e.key === 'ArrowRight' && idx >= 0 && idx < series.length - 1) setPinnedDay(series[idx + 1].day);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pinnedDay, idx, series, setPinnedDay]);

  if (!pinnedDay || idx < 0) return null;
  const day = series[idx];
  const isToday = idx === series.length - 1;

  return (
    <>
      <div className="scrim scrim-light" onClick={() => setPinnedDay(null)} />
      <aside className="drawer drawer-narrow" role="dialog" aria-modal="true" aria-labelledby="day-title">
        <div className="drawer-head">
          <div>
            <div className="subtle" style={{ fontSize: 12 }}>Day detail{isToday ? ' · so far today' : ''}</div>
            <h2 id="day-title" className="drawer-title">{fmtDay(day.day, 'long')}</h2>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Previous day" disabled={idx === 0} onClick={() => setPinnedDay(series[idx - 1].day)}>←</button>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Next day" disabled={idx === series.length - 1} onClick={() => setPinnedDay(series[idx + 1].day)}>→</button>
            <button ref={closeRef} type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => setPinnedDay(null)}><IconX /></button>
          </div>
        </div>
        <div className="drawer-body">
          <div className="day-strip" role="tablist" aria-label="Pick a day">
            {series.map((d, i) => (
              <button key={d.day} type="button" role="tab" aria-selected={i === idx} className="day-chip" onClick={() => setPinnedDay(d.day)} title={fmtDay(d.day, 'long')}>
                <span>{new Date(`${d.day}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>
                <b>{Number(d.day.slice(8))}</b>
              </button>
            ))}
          </div>
          <table className="data day-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th className="num">This day</th>
                <th className="num">14-day avg</th>
                <th className="num">vs avg</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const v = Number(day[r.key]) || 0;
                const avg = series.reduce((a, d) => a + (Number(d[r.key]) || 0), 0) / series.length;
                const rel = avg > 0 ? (v - avg) / avg : null;
                return (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td className="num"><b><AnimatedNumber value={v} unit={r.unit} /></b></td>
                    <td className="num subtle">{fmt(Math.round(avg * 10) / 10, r.unit)}</td>
                    <td className="num"><Delta value={rel} good="up" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="subtle" style={{ fontSize: 12, margin: 0 }}>
            Use ← and → to move between days. Daily values cover the 14 IST days the Dashboard API exposes.
          </p>
        </div>
      </aside>
    </>
  );
}

/** Tweens to a new value when data refreshes; flashes once so the change is noticed. Respects reduced motion. */
export function AnimatedNumber({ value, unit = 'int', className }: { value: number; unit?: Unit; className?: string }) {
  const [shown, setShown] = useState(value);
  const [flash, setFlash] = useState(false);
  const prev = useRef(value);
  const first = useRef(true);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (first.current) {
      first.current = false;
      setShown(value);
      return;
    }
    if (from === value) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 900);
    if (reduce) {
      setShown(value);
      return () => clearTimeout(t);
    }
    const start = performance.now();
    const dur = 600;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(from + (value - from) * eased);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [value]);

  const display = unit === 'pct' ? shown : unit === 'inr2' ? shown : Math.round(shown);
  return <span className={`${className ?? ''} ${flash ? 'num-flash' : ''}`}>{fmt(display, unit)}</span>;
}
