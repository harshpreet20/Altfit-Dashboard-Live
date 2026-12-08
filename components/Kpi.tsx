'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDashboard } from './DashboardProvider';
import { Delta, InfoTip, Popover } from './ui';
import { Sparkline, TimeSeriesChart } from './charts';
import { IconSliders, IconX } from './icons';
import { fmt } from '@/lib/format';
import { KPIS, RANGE_COMPARISON_LABEL, delta, kpi, rangeDays, seriesOf, sortedSeries, type KpiDef } from '@/lib/metrics';
import { SECTION_PATH } from '@/lib/nav';
import { AnimatedNumber } from './DayPanel';

export function KpiCard({ def, index = 0 }: { def: KpiDef; index?: number }) {
  const { data, range, openDrill } = useDashboard();
  if (!data) return null;
  const r = def.compute(data, range);
  const d = delta(r);
  const cmp = RANGE_COMPARISON_LABEL[range];
  const series = def.spark ? seriesOf(data, def.spark.key).map((p) => p.value) : null;
  const activeFrom = series ? (range === '30d' ? 0 : Math.max(0, series.length - rangeDays(data, range).length)) : 0;

  return (
    <button
      type="button"
      className="kpi reveal"
      style={{ ['--i' as string]: index }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
      }}
      onClick={() => openDrill(def.id)} aria-label={`${def.label}: ${r.value === null ? 'not available' : fmt(r.value, def.unit)}. Open details.`}>
      <span className="kpi-label">
        {def.label}
        <InfoTip>
          {def.definition}
          <br />
          <code>{def.source}</code>
        </InfoTip>
        {def.live && (
          <span className="badge-live" style={{ marginLeft: 'auto' }}>
            <span className="live-dot" style={{ width: 6, height: 6 }} /> Live
          </span>
        )}
      </span>
      <span className="kpi-value-row">
        {r.value === null ? (
          <span className="kpi-value na">Not available for this range</span>
        ) : (
          <AnimatedNumber className="kpi-value" value={r.value} unit={def.unit} />
        )}
        {series && r.value !== null && <Sparkline values={series} activeFrom={activeFrom} label={`${def.spark!.label}, last 14 days`} />}
      </span>
      <span className="kpi-foot">
        {d !== null ? (
          <>
            <Delta value={d} good={def.good} />
            <span>{cmp}</span>
          </>
        ) : r.context ? (
          <span>{r.context}</span>
        ) : r.unavailable ? (
          <span className="subtle">{r.unavailable}</span>
        ) : (
          <span className="subtle">{r.basis}{cmp && r.previous === null && !def.live ? ' · no prior data' : ''}</span>
        )}
      </span>
    </button>
  );
}

const STORAGE = 'altfit.overview.kpis';
const DEFAULT_ORDER = KPIS.map((k) => k.id);

/** Overview KPI grid with user-customisable visibility and order, persisted per browser. */
export function KpiGrid() {
  const [layout, setLayout] = useState<{ id: string; on: boolean }[]>(DEFAULT_ORDER.map((id) => ({ id, on: true })));

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE);
      if (!raw) return;
      const saved = JSON.parse(raw) as { id: string; on: boolean }[];
      const known = saved.filter((s) => DEFAULT_ORDER.includes(s.id));
      const missing = DEFAULT_ORDER.filter((id) => !known.some((k) => k.id === id)).map((id) => ({ id, on: true }));
      setLayout([...known, ...missing]);
    } catch {
      /* ignore corrupt preference */
    }
  }, []);

  const save = (next: { id: string; on: boolean }[]) => {
    setLayout(next);
    window.localStorage.setItem(STORAGE, JSON.stringify(next));
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= layout.length) return;
    const next = [...layout];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };

  return (
    <div className="grid" style={{ gap: 10 }}>
      <div className="section-head">
        <h2>Key metrics</h2>
        <p>Click any card for its breakdown.</p>
        <span style={{ flex: 1 }} />
        <Popover
          trigger={({ toggle }) => (
            <button type="button" className="btn btn-sm no-print" onClick={toggle}>
              <IconSliders size={13} /> Customize
            </button>
          )}
        >
          {() => (
            <div style={{ width: 280, padding: 4 }}>
              <div className="popover-note">Choose and order the cards. Saved in this browser.</div>
              {layout.map((l, i) => (
                <div className="customize-row" key={l.id}>
                  <input type="checkbox" id={`kpi-${l.id}`} checked={l.on} onChange={(e) => save(layout.map((x) => (x.id === l.id ? { ...x, on: e.target.checked } : x)))} />
                  <label htmlFor={`kpi-${l.id}`} style={{ flex: 1 }}>{kpi(l.id).label}</label>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${kpi(l.id).label} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Move ${kpi(l.id).label} down`} disabled={i === layout.length - 1} onClick={() => move(i, 1)}>↓</button>
                </div>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} onClick={() => save(DEFAULT_ORDER.map((id) => ({ id, on: true })))}>
                Reset to default
              </button>
            </div>
          )}
        </Popover>
      </div>
      <div className="grid grid-kpi">
        {layout.filter((l) => l.on).map((l, i) => <KpiCard key={l.id} def={kpi(l.id)} index={i} />)}
      </div>
    </div>
  );
}

/** Drill-down drawer for a KPI: 14-day trend, period comparison, definition, source. */
export function KpiDrawer() {
  const { data, range, drill, openDrill } = useDashboard();
  useEffect(() => {
    if (!drill) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && openDrill(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drill, openDrill]);
  if (!drill || !data) return null;
  const def = KPIS.find((k) => k.id === drill);
  if (!def) return null;
  const allRanges = (['today', '7d', '14d', '30d'] as const).map((rk) => ({ rk, r: def.compute(data, rk) }));
  const s = def.spark ? sortedSeries(data) : [];
  const days = s.map((x) => x.day);
  const values = def.spark ? s.map((x) => Number(x[def.spark!.key]) || 0) : [];
  const highlight = range === '30d' ? undefined : Math.max(0, days.length - rangeDays(data, range).length);

  return (
    <>
      <div className="scrim" onClick={() => openDrill(null)} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-head">
          <div>
            <div className="subtle" style={{ fontSize: 12 }}>Metric detail</div>
            <h2 id="drawer-title" style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 600 }}>{def.label}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" style={{ marginLeft: 'auto' }} aria-label="Close" onClick={() => openDrill(null)} autoFocus>
            <IconX />
          </button>
        </div>
        <div className="drawer-body">
          <div className="stats">
            {allRanges.map(({ rk, r }) => (
              <div className="stat" key={rk} style={rk === range ? { background: 'var(--accent-soft)' } : undefined}>
                <div className="stat-label">{{ today: 'Today', '7d': '7 days', '14d': '14 days', '30d': '30 days' }[rk]}</div>
                <div className={`stat-value ${r.value === null ? 'na' : ''}`}>{r.value === null ? 'n/a' : fmt(r.value, def.unit)}</div>
                <div className="stat-note">
                  {delta(r) !== null ? <Delta value={delta(r)} good={def.good} /> : r.previous !== null ? `prev ${fmt(r.previous, def.unit)}` : r.basis}
                </div>
              </div>
            ))}
          </div>
          {def.spark && days.length > 1 && (
            <div>
              <div className="card-title" style={{ marginBottom: 8 }}>{def.spark.label} · last 14 days</div>
              <TimeSeriesChart sync={false} days={days} series={[{ name: def.spark.label, values }]} unit={def.unit === 'pct' ? 'int' : def.unit} kind="bar" height={220} highlightFrom={highlight} ariaLabel={`${def.spark.label}, last 14 days`} />
            </div>
          )}
          <dl className="def-list">
            <dt>Definition</dt>
            <dd>{def.definition}</dd>
            <dt>Source</dt>
            <dd><code>{def.source}</code></dd>
            <dt>Basis</dt>
            <dd>{def.compute(data, range).basis}. Days are India days (IST midnight).</dd>
            <dt>Refreshed</dt>
            <dd>{new Date(data.generated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</dd>
          </dl>
          <Link className="btn" href={`${SECTION_PATH[def.section]}?range=${range}`} onClick={() => openDrill(null)} style={{ justifySelf: 'start' }}>
            Open {def.section} analytics →
          </Link>
        </div>
      </aside>
    </>
  );
}
