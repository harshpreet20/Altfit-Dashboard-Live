'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconInfo, IconArrowUp, IconArrowDown, IconLock } from './icons';
import { fmt, fmtDelta, type Unit } from '@/lib/format';
import type { Health } from '@/lib/metrics';
import { useDashboard } from './DashboardProvider';

export function InfoTip({ children, label = 'More information' }: { children: ReactNode; label?: string }) {
  return (
    <span className="info" tabIndex={0} aria-label={label} role="note" onClick={(e) => e.stopPropagation()}>
      <IconInfo />
      <span className="info-bubble" role="tooltip">
        {children}
      </span>
    </span>
  );
}

export function Card({
  title,
  sub,
  info,
  actions,
  children,
  className = '',
  bodyClass = 'card-body',
}: {
  title?: ReactNode;
  sub?: ReactNode;
  info?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div style={{ minWidth: 0 }}>
            {title && (
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {title}
                {info && <InfoTip>{info}</InfoTip>}
              </h3>
            )}
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Delta({ value, good }: { value: number | null; good: 'up' | 'down' | 'neutral' }) {
  if (value === null) return null;
  const dir = value > 0.0005 ? 'up' : value < -0.0005 ? 'down' : 'flat';
  const cls = dir === 'flat' || good === 'neutral' ? 'flat' : `${dir}-${(dir === 'up') === (good === 'up') ? 'good' : 'bad'}`;
  return (
    <span className={`delta ${cls}`} aria-label={`${dir === 'up' ? 'Up' : dir === 'down' ? 'Down' : 'Unchanged'} ${fmtDelta(Math.abs(value))}`}>
      {dir === 'up' ? <IconArrowUp /> : dir === 'down' ? <IconArrowDown /> : null}
      {fmtDelta(Math.abs(value)).replace(/^[+−]/, '')}
    </span>
  );
}

export interface StatItem {
  label: string;
  value: number | null | undefined;
  unit?: Unit;
  note?: ReactNode;
  info?: ReactNode;
  na?: string;
}

export function Stats({ items }: { items: StatItem[] }) {
  return (
    <div className="stats">
      {items.map((s) => {
        const missing = s.value === null || s.value === undefined || !Number.isFinite(s.value);
        return (
          <div className="stat" key={s.label}>
            <div className="stat-label">
              {s.label}
              {s.info && <InfoTip>{s.info}</InfoTip>}
            </div>
            <div className={`stat-value ${missing ? 'na' : ''}`}>{missing ? s.na ?? 'Not available' : fmt(s.value as number, s.unit)}</div>
            {s.note && <div className="stat-note">{s.note}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function StatusPill({ status, label }: { status: Health; label?: string }) {
  const text = label ?? { good: 'Healthy', warning: 'Degraded', critical: 'Down', unknown: 'No data' }[status];
  const glyph = { good: '✓', warning: '!', critical: '×', unknown: '–' }[status];
  return (
    <span className={`status ${status}`}>
      <span className="status-dot" aria-hidden="true" />
      <span aria-hidden="true" style={{ fontWeight: 700, fontSize: 11 }}>{glyph}</span>
      {text}
    </span>
  );
}

export function Skeleton({ h = 16, w = '100%', style }: { h?: number; w?: number | string; style?: React.CSSProperties }) {
  return <div className="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
}

export function SkeletonPage() {
  return (
    <div className="grid" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-kpi">
        {Array.from({ length: 8 }).map((_, i) => (
          <div className="card card-pad" key={i} style={{ display: 'grid', gap: 10 }}>
            <Skeleton h={12} w="45%" />
            <Skeleton h={26} w="60%" />
            <Skeleton h={12} w="80%" />
          </div>
        ))}
      </div>
      <div className="grid grid-21">
        <div className="card card-pad"><Skeleton h={260} /></div>
        <div className="card card-pad"><Skeleton h={260} /></div>
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {children && <p>{children}</p>}
    </div>
  );
}

export function PeopleLocked({ what }: { what: string }) {
  const { snap } = useDashboard();
  const reason = snap?.peopleBlockedBy ?? 'key_scope';
  const body = {
    key_scope: <>The server&apos;s Dashboard API key reports summary access (neither <code>access.people</code> nor <code>scope: &quot;people&quot;</code>). Issue a key with people access and set <code>ALTFIT_DASHBOARD_KEY</code>.</>,
    no_auth: <>The key has people access, but dashboard sign-in is off, so everyone is treated as a viewer and names are withheld. Set <code>DASHBOARD_USERS</code> (for example <code>you:password:admin</code>) and sign in as an admin.</>,
    role: <>The key has people access, but you are signed in as a viewer. Sign in with an admin account from <code>DASHBOARD_USERS</code>.</>,
  }[reason];
  return (
    <div className="empty">
      <div style={{ display: 'inline-flex', marginBottom: 6, color: 'var(--ink-3)' }}><IconLock size={18} /></div>
      <div className="empty-title">{what} is hidden</div>
      <p>{body} Counts elsewhere on the page are unaffected.</p>
    </div>
  );
}

export interface Gap {
  metric: string;
  why: ReactNode;
}

export function DataGaps({ title = 'Not yet measurable', intro, gaps }: { title?: string; intro?: ReactNode; gaps: Gap[] }) {
  return (
    <section className="card gap-card">
      <div>
        <h3 className="card-title">{title}</h3>
        {intro && <p className="card-sub" style={{ marginTop: 4 }}>{intro}</p>}
      </div>
      <ul className="gap-list">
        {gaps.map((g) => (
          <li key={g.metric}>
            <span className="gap-metric">{g.metric}</span>
            <span className="gap-why">{g.why}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small dropdown anchored to a trigger, closes on outside click / Escape. */
export function Popover({
  trigger,
  children,
  align = 'right',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div className="popover" style={{ top: 'calc(100% + 6px)', [align]: 0 }} role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
