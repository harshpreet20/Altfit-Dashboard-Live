'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { fmt, fmtAxis, fmtDay, type Unit } from '@/lib/format';
import { Card, Popover } from './ui';
import { IconDownload, IconTable } from './icons';
import { downloadCsv, exportPng, exportSvg, type CsvValue } from '@/lib/export';

// Hand-rolled SVG charts. Specs follow the dataviz method: 2px lines, <=24px bars
// with 4px rounded data-ends, hairline solid grid, 10% area wash, crosshair
// tooltips on lines, per-mark tooltips on bars, keyboard-accessible, table view.

export const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
export const ORDINAL = ['var(--o1)', 'var(--o2)', 'var(--o3)', 'var(--o4)', 'var(--o5)', 'var(--o6)'];

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver((entries) => setW(Math.floor(entries[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceStep(raw: number): number {
  if (raw <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

/** Clean axis ticks (0, 10, 20, 30 / 0, 500, 1,000) covering max with about four steps. */
export function ticks(max: number, unit: Unit): number[] {
  let step = niceStep(Math.max(max, 1) / 4);
  if (unit === 'int' || unit === 'inr') step = Math.max(1, Math.round(step));
  const top = Math.max(step, Math.ceil(max / step) * step);
  const out: number[] = [];
  for (let v = 0; v <= top + step / 1000; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Rounded-top column path, square at the baseline. */
function colPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

// ---------------------------------------------------------------------------

export function Sparkline({ values, activeFrom = 0, height = 32, width = 96, label }: { values: number[]; activeFrom?: number; height?: number; width?: number; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 6)] as const);
  const d = (from: number, to: number) => pts.slice(from, to + 1).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const a = Math.max(0, Math.min(activeFrom, values.length - 1));
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} role="img" aria-label={label} style={{ flex: 'none' }}>
      {a > 0 && <path d={d(0, a)} fill="none" stroke="var(--s-muted)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />}
      <path d={d(a, values.length - 1)} fill="none" stroke="var(--accent)" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill="var(--accent)" />
    </svg>
  );
}

// ---------------------------------------------------------------------------

export interface Series {
  name: string;
  values: number[];
  color?: string;
}

export function TimeSeriesChart({
  days,
  series,
  unit = 'int',
  kind = 'line',
  height = 240,
  highlightFrom,
  onSelect,
  selectedIndex,
  ariaLabel,
  xFormat = fmtDay,
}: {
  /** Category keys along x; IST days by default (see xFormat). */
  xFormat?: (key: string, style?: 'short' | 'long') => string;
  days: string[];
  series: Series[];
  unit?: Unit;
  kind?: 'line' | 'bar';
  height?: number;
  /** Index from which days are inside the selected range; earlier days get no band. */
  highlightFrom?: number;
  onSelect?: (index: number) => void;
  selectedIndex?: number | null;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const clipId = useId();
  const pad = { l: 44, r: 14, t: 12, b: 26 };
  const innerW = Math.max(0, width - pad.l - pad.r);
  const innerH = height - pad.t - pad.b;
  const n = days.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const yt = ticks(max, unit);
  const yMax = yt[yt.length - 1];
  const band = n > 0 ? innerW / n : 0;
  const xLine = (i: number) => pad.l + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const xBand = (i: number) => pad.l + i * band + band / 2;
  const x = kind === 'bar' ? xBand : xLine;
  const y = (v: number) => pad.t + innerH - (v / yMax) * innerH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(innerW / 56))));
  const colors = series.map((s, i) => s.color ?? SERIES[i]);

  const indexFromX = useCallback(
    (px: number) => {
      if (n === 0) return null;
      const rel = px - pad.l;
      const i = kind === 'bar' ? Math.floor(rel / band) : Math.round((rel / innerW) * (n - 1));
      return Math.max(0, Math.min(n - 1, i));
    },
    [n, band, innerW, kind, pad.l],
  );

  const onKey = (e: KeyboardEvent) => {
    if (n === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setHover((h) => {
        const cur = h ?? n - 1;
        return Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1)));
      });
    } else if ((e.key === 'Enter' || e.key === ' ') && hover !== null && onSelect) {
      e.preventDefault();
      onSelect(hover);
    } else if (e.key === 'Escape') setHover(null);
  };

  const tipLeft = hover === null ? 0 : x(hover);
  const flip = tipLeft > width - 170;

  return (
    <div className="chart" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel}>
          <defs>
            <clipPath id={clipId}>
              <rect x={pad.l} y={pad.t - 6} width={innerW + 6} height={innerH + 8} />
            </clipPath>
          </defs>
          {highlightFrom !== undefined && highlightFrom > 0 && highlightFrom < n && (
            <rect
              x={kind === 'bar' ? pad.l + highlightFrom * band : xLine(highlightFrom) - innerW / Math.max(1, n - 1) / 2}
              y={pad.t}
              width={kind === 'bar' ? innerW - highlightFrom * band : pad.l + innerW - (xLine(highlightFrom) - innerW / Math.max(1, n - 1) / 2)}
              height={innerH}
              fill="var(--accent)"
              opacity={0.045}
            />
          )}
          {yt.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + innerW} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="axis-text">
                {fmtAxis(t, unit)}
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            i % labelEvery === (n - 1) % labelEvery ? (
              <text key={d} x={x(i)} y={height - 6} textAnchor="middle" className="axis-text">
                {xFormat(d)}
              </text>
            ) : null,
          )}

          {kind === 'bar' &&
            series.slice(0, 1).map((s, si) => {
              const bw = Math.min(24, Math.max(3, band - 6));
              return s.values.map((v, i) => {
                const h = (v / yMax) * innerH;
                const dimmed = selectedIndex !== undefined && selectedIndex !== null && selectedIndex !== i;
                return (
                  <path
                    key={`${si}-${i}`}
                    d={colPath(xBand(i) - bw / 2, pad.t + innerH - h, bw, h)}
                    fill={colors[si]}
                    opacity={dimmed ? 0.35 : hover === i ? 0.85 : 1}
                  />
                );
              });
            })}

          {kind === 'line' &&
            series.map((s, si) => {
              const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
              const area = series.length === 1 ? `${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z` : null;
              const lx = x(n - 1);
              const ly = y(s.values[n - 1] ?? 0);
              return (
                <g key={s.name} clipPath={`url(#${clipId})`}>
                  {area && <path d={area} fill={colors[si]} opacity={0.1} />}
                  <path d={d} fill="none" stroke={colors[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx={lx} cy={ly} r={4} fill={colors[si]} stroke="var(--surface)" strokeWidth={2} />
                </g>
              );
            })}

          {hover !== null && kind === 'line' && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} stroke="var(--ink-3)" strokeWidth={1} />
              {series.map((s, si) => (
                <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4} fill={colors[si]} stroke="var(--surface)" strokeWidth={2} />
              ))}
            </g>
          )}

          <rect
            x={pad.l}
            y={pad.t}
            width={innerW}
            height={innerH}
            fill="transparent"
            tabIndex={0}
            role="application"
            aria-label={`${ariaLabel}. Use left and right arrow keys to read values.`}
            style={{ cursor: onSelect ? 'pointer' : 'crosshair', outline: 'none' }}
            onPointerMove={(e) => {
              const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
              setHover(indexFromX(e.clientX - box.left));
            }}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover((h) => h ?? n - 1)}
            onBlur={() => setHover(null)}
            onKeyDown={onKey}
            onClick={() => hover !== null && onSelect?.(hover)}
          />
        </svg>
      )}
      {hover !== null && width > 0 && (
        <div className="chart-tooltip" style={{ top: 4, left: flip ? undefined : tipLeft + 12, right: flip ? width - tipLeft + 12 : undefined }} aria-live="polite">
          <div className="tt-title">{xFormat(days[hover], 'long')}</div>
          {series.map((s, si) => (
            <div className="tt-row" key={s.name}>
              <span className="tt-key" style={{ background: colors[si] }} />
              <span className="tt-val">{fmt(s.values[hover] ?? 0, unit)}</span>
              <span className="tt-name">{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ items, shape = 'line' }: { items: { name: string; color: string }[]; shape?: 'line' | 'swatch' }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span className="legend-item" key={i.name}>
          <span className={shape === 'line' ? 'legend-line' : 'legend-swatch'} style={{ background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

export interface BarItem {
  label: string;
  value: number;
  note?: string;
}

export function HBarList({
  items,
  unit = 'int',
  onSelect,
  selected,
  color = 'var(--s1)',
  max: maxOverride,
  limit = 8,
  ariaLabel,
  format,
}: {
  /** Display formatter for labels; selection still uses the raw label. */
  format?: (label: string) => string;
  items: BarItem[];
  unit?: Unit;
  onSelect?: (label: string | null) => void;
  selected?: string | null;
  color?: string;
  max?: number;
  limit?: number;
  ariaLabel: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  const max = maxOverride ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div role="list" aria-label={ariaLabel}>
      {shown.map((it) => {
        const Tag = onSelect ? 'button' : 'div';
        return (
          <Tag
            key={it.label}
            role="listitem"
            className={`hbar-row ${onSelect ? 'clickable' : ''}`}
            {...(onSelect
              ? { type: 'button' as const, 'aria-pressed': selected === it.label, onClick: () => onSelect(selected === it.label ? null : it.label) }
              : {})}
            title={it.note ? `${format ? format(it.label) : it.label}: ${fmt(it.value, unit)} · ${it.note}` : `${format ? format(it.label) : it.label}: ${fmt(it.value, unit)}`}
          >
            <span className="hbar-label">{format ? format(it.label) : it.label}</span>
            <span className="hbar-track">
              <span className="hbar-fill" style={{ width: `${(it.value / max) * 100}%`, background: color, opacity: selected && selected !== it.label ? 0.35 : 1 }} />
            </span>
            <span className="hbar-val">{fmt(it.value, unit)}</span>
          </Tag>
        );
      })}
      {items.length > limit && (
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 4 }} onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function SegmentedBar({ parts, unit = 'int', ariaLabel }: { parts: { label: string; value: number; color: string; ink?: string }[]; unit?: Unit; ariaLabel: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const [ref, width] = useWidth<HTMLDivElement>();
  if (total <= 0) return <div className="muted" style={{ fontSize: 12.5 }}>No data</div>;
  return (
    <div>
      <div className="segbar" ref={ref} role="img" aria-label={`${ariaLabel}: ${parts.map((p) => `${p.label} ${fmt(p.value, unit)} (${Math.round((p.value / total) * 100)}%)`).join(', ')}`}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => {
            const share = p.value / total;
            const label = `${Math.round(share * 100)}%`;
            const fits = width * share > label.length * 7.5 + 16;
            return (
              <div key={p.label} style={{ flex: `${p.value} 0 0`, background: p.color, color: p.ink ?? '#fff' }} title={`${p.label}: ${fmt(p.value, unit)} (${label})`}>
                {fits ? label : ''}
              </div>
            );
          })}
      </div>
      <div className="legend" style={{ marginTop: 10, marginBottom: 0 }}>
        {parts.map((p) => (
          <span className="legend-item" key={p.label}>
            <span className="legend-swatch" style={{ background: p.color }} />
            {p.label} <b style={{ color: 'var(--ink)', fontWeight: 600 }} className="tabular">{fmt(p.value, unit)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Funnel({
  steps,
  onSelect,
  selected,
  ariaLabel,
}: {
  steps: { id: string; label: string; value: number }[];
  onSelect?: (id: string | null) => void;
  selected?: string | null;
  ariaLabel: string;
}) {
  const top = Math.max(1, steps[0]?.value ?? 0);
  return (
    <div className="funnel" role="list" aria-label={ariaLabel}>
      {steps.map((s, i) => {
        const conv = i === 0 ? null : steps[i - 1].value > 0 ? s.value / steps[i - 1].value : null;
        const Tag = onSelect ? 'button' : 'div';
        return (
          <Tag
            key={s.id}
            role="listitem"
            className={`funnel-step ${onSelect ? 'clickable' : ''}`}
            {...(onSelect ? { type: 'button' as const, 'aria-pressed': selected === s.id, onClick: () => onSelect(selected === s.id ? null : s.id) } : {})}
          >
            <span>{s.label}</span>
            <span className="hbar-track" style={{ height: 22 }}>
              <span className="funnel-bar hbar-fill" style={{ width: `${(s.value / top) * 100}%`, background: ORDINAL[Math.min(i, ORDINAL.length - 1)], opacity: selected && selected !== s.id ? 0.4 : 1 }} />
            </span>
            <span className="funnel-val">
              <b>{fmt(s.value)}</b>
              {conv !== null && <span>{Math.round(conv * 100)}%</span>}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Rows are metrics on different scales, so each row is shaded against its own max. */
export function Heatmap({ columns, rows, ariaLabel }: { columns: string[]; rows: { label: string; values: number[]; unit?: Unit }[]; ariaLabel: string }) {
  const [tip, setTip] = useState<{ r: number; c: number } | null>(null);
  const ramp = ['#f1f5fb', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#0f4a96'];
  return (
    <div style={{ overflowX: 'auto' }}>
      <div className="heat" role="table" aria-label={ariaLabel} style={{ gridTemplateColumns: `120px repeat(${columns.length}, minmax(22px, 1fr))`, minWidth: 120 + columns.length * 26 }}>
        <span role="columnheader" />
        {columns.map((c, i) => (
          <span key={c} role="columnheader" className="axis-text" style={{ textAlign: 'center', color: 'var(--ink-3)', visibility: i % 2 === (columns.length - 1) % 2 ? 'visible' : 'hidden' }}>
            {fmtDay(c).split(' ')[0]}
          </span>
        ))}
        {rows.map((row, ri) => {
          const max = Math.max(1, ...row.values);
          return (
            <div key={row.label} role="row" style={{ display: 'contents' }}>
              <span role="rowheader" style={{ alignSelf: 'center', color: 'var(--ink-2)', fontSize: 12 }}>{row.label}</span>
              {row.values.map((v, ci) => {
                const step = v <= 0 ? 0 : 1 + Math.min(ramp.length - 2, Math.floor((v / max) * (ramp.length - 1)));
                return (
                  <span
                    key={ci}
                    role="cell"
                    tabIndex={0}
                    className="heat-cell"
                    style={{ background: ramp[step] }}
                    aria-label={`${row.label}, ${fmtDay(columns[ci], 'long')}: ${fmt(v, row.unit)}`}
                    onPointerEnter={() => setTip({ r: ri, c: ci })}
                    onPointerLeave={() => setTip(null)}
                    onFocus={() => setTip({ r: ri, c: ci })}
                    onBlur={() => setTip(null)}
                  >
                    {tip && tip.r === ri && tip.c === ci && (
                      <span className="chart-tooltip" style={{ bottom: 'calc(100% + 6px)', left: '50%', transform: 'translateX(-50%)' }}>
                        <span className="tt-title" style={{ display: 'block' }}>{fmtDay(columns[ci], 'long')}</span>
                        <span className="tt-row"><span className="tt-val">{fmt(v, row.unit)}</span><span className="tt-name">{row.label}</span></span>
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 11.5, color: 'var(--ink-3)' }}>
        Less
        {ramp.map((c) => (
          <span key={c} style={{ width: 14, height: 10, borderRadius: 3, background: c }} />
        ))}
        More · shaded per row
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Card wrapper adding a table view and PNG / SVG / CSV export to any chart. */
export function ChartCard({
  title,
  sub,
  info,
  table,
  children,
  className,
  extraActions,
}: {
  title: string;
  sub?: ReactNode;
  info?: ReactNode;
  table?: { headers: string[]; rows: CsvValue[][]; numeric?: boolean[] };
  children: ReactNode;
  className?: string;
  extraActions?: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasSvg, setHasSvg] = useState(false);
  useEffect(() => {
    setHasSvg(!!bodyRef.current?.querySelector('.chart svg'));
  });
  const svg = () => bodyRef.current?.querySelector('.chart svg') as SVGSVGElement | null;
  const rows = useMemo(() => table?.rows ?? [], [table]);

  return (
    <Card
      title={title}
      sub={sub}
      info={info}
      className={className}
      actions={
        <>
          {extraActions}
          {table && (
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-pressed={showTable} title={showTable ? 'Show chart' : 'Show table'} aria-label={showTable ? 'Show chart' : 'Show table'} onClick={() => setShowTable((s) => !s)}>
              <IconTable size={14} />
            </button>
          )}
          <Popover
            trigger={({ toggle }) => (
              <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Export" aria-label={`Export ${title}`} onClick={toggle}>
                <IconDownload size={14} />
              </button>
            )}
          >
            {(close) => (
              <>
                <button type="button" className="popover-row" disabled={!hasSvg || showTable} onClick={() => { const s = svg(); if (s) exportPng(s, title); close(); }}>
                  <span className="check" />PNG image
                </button>
                <button type="button" className="popover-row" disabled={!hasSvg || showTable} onClick={() => { const s = svg(); if (s) exportSvg(s, title); close(); }}>
                  <span className="check" />SVG vector
                </button>
                <button type="button" className="popover-row" disabled={!table} onClick={() => { if (table) downloadCsv(title, table.headers, table.rows); close(); }}>
                  <span className="check" />CSV data
                </button>
              </>
            )}
          </Popover>
        </>
      }
    >
      <div ref={bodyRef}>
        {showTable && table ? (
          <div className="table-wrap" style={{ maxHeight: 320 }}>
            <table className="data">
              <thead>
                <tr>{table.headers.map((h, i) => <th key={h} className={table.numeric?.[i] ? 'num' : ''}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri}>{r.map((c, ci) => <td key={ci} className={table.numeric?.[ci] ? 'num' : ''}>{c === null || c === undefined ? '–' : String(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </Card>
  );
}

/** Gives a chart the full height of its flex parent (used by the wall view). */
export function FillHeight({ children, min = 120 }: { children: (height: number) => ReactNode; min?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setH(Math.floor(e[0].contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ flex: 1, minHeight: min, position: 'relative' }}>
      <div style={{ position: 'absolute', inset: 0 }}>{h > 0 && children(Math.max(min, h))}</div>
    </div>
  );
}
