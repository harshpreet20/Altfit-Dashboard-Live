'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useDashboard } from './DashboardProvider';
import { Popover } from './ui';
import { KpiDrawer } from './Kpi';
import { CommandPalette } from './CommandPalette';
import { ALL_NAV, NAV, SECTION_PATH } from '@/lib/nav';
import { RANGES, UNSUPPORTED_RANGES } from '@/lib/metrics';
import { fmtAgo } from '@/lib/format';
import type { Section } from '@/lib/metrics';
import {
  IconBolt, IconCalendar, IconChevron, IconCommunity, IconMenu, IconOverview, IconPlug, IconPrinter, IconPulse, IconRefresh, IconRupee, IconSearch, IconStore, IconUsers,
} from './icons';

const ICONS: Record<Section, (p: { size?: number }) => ReactNode> = {
  overview: IconOverview,
  membership: IconUsers,
  revenue: IconRupee,
  events: IconCalendar,
  engagement: IconPulse,
  communities: IconCommunity,
  vendors: IconStore,
  automation: IconBolt,
  integrations: IconPlug,
  messages: (p) => (
    <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9h8M8 12h5" />
    </svg>
  ),
};

function RangeSelect() {
  const { range, setRange } = useDashboard();
  const current = RANGES.find((r) => r.key === range)!;
  return (
    <Popover
      trigger={({ toggle, open }) => (
        <button type="button" className="btn" onClick={toggle} aria-haspopup="menu" aria-expanded={open}>
          <IconCalendar size={14} /> {current.label} <IconChevron size={13} />
        </button>
      )}
    >
      {(close) => (
        <>
          {RANGES.map((r) => (
            <button key={r.key} type="button" role="menuitemradio" aria-checked={r.key === range} className="popover-row" onClick={() => { setRange(r.key); close(); }}>
              <span className="check">{r.key === range ? '✓' : ''}</span>
              {r.label}
            </button>
          ))}
          <div className="popover-sep" />
          {UNSUPPORTED_RANGES.map((label) => (
            <button key={label} type="button" className="popover-row" disabled title="Needs historical data the Dashboard API does not expose yet">
              <span className="check" />
              {label}
            </button>
          ))}
          <div className="popover-note">
            The Dashboard API exposes 14 days of daily history plus rolling 30-day totals. Longer ranges need a history endpoint (see docs/API-GAPS.md).
          </div>
        </>
      )}
    </Popover>
  );
}

function Freshness() {
  const { snap, live, setLive, refresh, refetching, error, lastSuccessAt } = useDashboard();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);
  const stale = snap?.stale || (!!error && !!snap);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => setLive(!live)}
        title={live ? 'Auto-refresh every 30s. Click to pause.' : 'Auto-refresh paused. Click to resume.'}
        aria-pressed={live}
      >
        <span className={`live-dot ${!live ? 'paused' : stale ? 'stale' : ''}`} />
        <span className="hide-sm">{live ? (stale ? 'Stale' : 'Live') : 'Paused'}</span>
      </button>
      <span className="subtle hide-sm" style={{ fontSize: 12, minWidth: 92 }}>
        {snap ? `Updated ${fmtAgo(new Date(lastSuccessAt ?? Date.now()).toISOString())}` : ''}
      </span>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={refresh} disabled={refetching} aria-label="Refresh now" title="Refresh now">
        <IconRefresh size={14} style={refetching ? { animation: 'spin 1s linear infinite' } : undefined} />
      </button>
      <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { snap } = useDashboard();
  const [navOpen, setNavOpen] = useState(false);
  const [cmdk, setCmdk] = useState(false);
  const active = ALL_NAV.find((n) => SECTION_PATH[n.section] === pathname) ?? ALL_NAV[0];

  useEffect(() => setNavOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdk((o) => !o);
      } else if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setCmdk(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <nav className={`sidebar ${navOpen ? 'open' : ''}`} aria-label="Sections">
        <div className="brand">
          <span className="brand-mark">A</span>
          <span>
            <div className="brand-name">AltFit</div>
            <div className="brand-sub">Community Intelligence</div>
          </span>
        </div>
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="nav-group">{g.group}</div>
            {g.items.map((it) => {
              const Icon = ICONS[it.section];
              const href = SECTION_PATH[it.section];
              return (
                <Link key={it.section} href={href} className="nav-link" aria-current={pathname === href ? 'page' : undefined}>
                  <Icon size={16} />
                  {it.label}
                  {it.partial && <span className="nav-tag" title="Limited data in the current API">Partial</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="nav-group">Display</div>
        <Link href="/wall" className="nav-link">
          <IconOverview size={16} /> Ultrawide wall
        </Link>
        <div className="sidebar-foot">
          {snap && (
            <>
              <span>Signed in as {snap.role === 'admin' ? 'admin' : 'viewer'}</span>
              <span>API key scope: {snap.keyScope}</span>
            </>
          )}
          <span>Days are India days (IST)</span>
        </div>
      </nav>
      {navOpen && <div className="scrim" style={{ zIndex: 79 }} onClick={() => setNavOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <div className="topbar-inner">
            <button type="button" className="btn btn-ghost btn-icon menu-btn" aria-label="Open navigation" onClick={() => setNavOpen(true)}>
              <IconMenu />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="page-title">{active.label}</h1>
              <p className="page-desc hide-sm">{active.desc}</p>
            </div>
            <span className="topbar-spacer" />
            <div className="topbar-actions" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={() => setCmdk(true)} aria-label="Search analytics">
                <IconSearch size={14} />
                <span className="hide-sm" style={{ color: 'var(--ink-2)' }}>Search</span>
                <span className="kbd hide-sm">⌘K</span>
              </button>
              <RangeSelect />
              <Freshness />
              <button type="button" className="btn btn-icon" onClick={() => window.print()} title="Export this page as PDF" aria-label="Export this page as PDF">
                <IconPrinter size={15} />
              </button>
            </div>
          </div>
        </header>
        <main className="content" id="main">
          <div className="print-only" style={{ fontSize: 11, color: '#555' }}>
            AltFit Community Intelligence · {active.label}
            {snap ? ` · data as of ${new Date(snap.data.generated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST` : ''}
          </div>
          {children}
        </main>
      </div>
      <KpiDrawer />
      {cmdk && <CommandPalette onClose={() => setCmdk(false)} />}
    </div>
  );
}
