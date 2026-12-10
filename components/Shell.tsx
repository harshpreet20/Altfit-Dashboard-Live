'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useDashboard } from './DashboardProvider';
import { useInteraction } from './Interaction';
import { InfoTip } from './ui';
import { KpiDrawer } from './Kpi';
import { DayPanel } from './DayPanel';
import { CommandPalette } from './CommandPalette';
import { ALL_NAV, NAV, SECTION_PATH } from '@/lib/nav';
import { RANGES, UNSUPPORTED_RANGES } from '@/lib/metrics';
import { fmtAgo } from '@/lib/format';
import type { Section } from '@/lib/metrics';
import type { RangeKey } from '@/lib/types';
import {
  IconBolt, IconCalendar, IconCommunity, IconMenu, IconOverview, IconPlug, IconPrinter, IconPulse, IconRefresh, IconRupee, IconSearch, IconStore, IconUsers,
} from './icons';

const IconMessages = (p: { size?: number }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5h16v11H9l-5 4z" />
    <path d="M8 9h8M8 12h5" />
  </svg>
);
const IconLink = (p: { size?: number }) => (
  <svg width={p.size ?? 15} height={p.size ?? 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
const IconCompare = (p: { size?: number }) => (
  <svg width={p.size ?? 15} height={p.size ?? 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
    <path d="M6 20V10M10 20V4M15 20v-7M19 20V8" />
  </svg>
);
const IconPanel = (p: { size?: number }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M9 4v16" />
  </svg>
);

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
  invites: IconMessages,
  desk: IconMessages,
  messages: IconMessages,
};

function RangeTabs() {
  const { range, setRange } = useDashboard();
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div className="segmented range-tabs" role="tablist" aria-label="Date range">
        {RANGES.map((r, i) => (
          <button key={r.key} type="button" role="tab" aria-selected={r.key === range} aria-pressed={r.key === range} onClick={() => setRange(r.key)} title={`${r.label} (press ${i + 1})`}>
            {r.short}
          </button>
        ))}
      </div>
      <span className="hide-sm">
        <InfoTip label="About date ranges">
          Today and 7 days compare with the previous period. 14 days covers the full daily history the API exposes; 30 days uses rolling totals.
          Not yet available: {UNSUPPORTED_RANGES.join(', ').toLowerCase()} (needs a history endpoint, see docs/API-GAPS.md).
        </InfoTip>
      </span>
    </div>
  );
}

function CompareToggle() {
  const { range } = useDashboard();
  const { compare, setCompare } = useInteraction();
  const available = range === 'today' || range === '7d';
  return (
    <button
      type="button"
      className={`btn ${compare && available ? 'btn-active' : ''}`}
      aria-pressed={compare && available}
      disabled={!available}
      onClick={() => setCompare(!compare)}
      title={available ? 'Overlay the previous period on trend charts (C)' : 'Comparison needs an earlier window inside the 14 days of history: use Today or 7D'}
    >
      <IconCompare /> <span className="hide-md">Compare</span>
    </button>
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
    <div className="freshness">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => setLive(!live)}
        title={live ? 'Auto-refresh every 30s. Click to pause.' : 'Auto-refresh paused. Click to resume.'}
        aria-pressed={live}
      >
        <span className={`live-dot ${!live ? 'paused' : stale ? 'stale' : 'pulse'}`} />
        <span className="hide-sm">{live ? (stale ? 'Stale' : 'Live') : 'Paused'}</span>
      </button>
      <span className="subtle hide-md" style={{ fontSize: 12, minWidth: 84 }}>
        {snap ? fmtAgo(new Date(lastSuccessAt ?? Date.now()).toISOString()) : ''}
      </span>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={refresh} disabled={refetching} aria-label="Refresh now (R)" title="Refresh now (R)">
        <IconRefresh size={14} className={refetching ? 'spin' : undefined} />
      </button>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['⌘ K  or  /', 'Search everything'],
  ['1 – 4', 'Today, 7, 14, 30 days'],
  ['C', 'Toggle previous-period comparison'],
  ['R', 'Refresh now'],
  ['[', 'Collapse or expand the sidebar'],
  ['G then O / M / E / L', 'Go to overview, membership, events, message log'],
  ['← →', 'Move through a chart, or between days in day detail'],
  ['Enter', 'Open day detail from a focused chart'],
  ['Esc', 'Close panels'],
  ['?', 'This list'],
];

function ShortcutSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="scrim scrim-modal" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="sheet-head">
          <h2>Keyboard shortcuts</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} autoFocus>Close</button>
        </div>
        <dl className="shortcut-list">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k}>
              <dt>{k.split('  or  ').map((part, i) => <span key={part}>{i > 0 && <span className="subtle"> or </span>}<kbd className="kbd">{part}</kbd></span>)}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { snap, setRange, refresh } = useDashboard();
  const { collapsed, setCollapsed, compare, setCompare, toast, shortcutsOpen, setShortcutsOpen, setPinnedDay } = useInteraction();
  const [navOpen, setNavOpen] = useState(false);
  const [cmdk, setCmdk] = useState(false);
  const active = ALL_NAV.find((n) => SECTION_PATH[n.section] === pathname) ?? ALL_NAV[0];

  useEffect(() => {
    setNavOpen(false);
    setPinnedDay(null);
  }, [pathname, setPinnedDay]);

  useEffect(() => {
    let gPending = false;
    let gTimer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdk((o) => !o);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      const go = (path: string) => router.push(path);
      if (gPending) {
        gPending = false;
        const map: Record<string, string> = { o: '/', m: '/membership', e: '/events', l: '/messages', r: '/revenue', i: '/integrations', a: '/automation', w: '/wall' };
        if (map[e.key]) go(map[e.key]);
        return;
      }
      const ranges: Record<string, RangeKey> = { '1': 'today', '2': '7d', '3': '14d', '4': '30d' };
      if (ranges[e.key]) setRange(ranges[e.key]);
      else if (e.key === '/') { e.preventDefault(); setCmdk(true); }
      else if (e.key === '?') setShortcutsOpen(true);
      else if (e.key === 'r') refresh();
      else if (e.key === 'c') setCompare(!compare);
      else if (e.key === '[') setCollapsed(!collapsed);
      else if (e.key === 'g') {
        gPending = true;
        clearTimeout(gTimer);
        gTimer = setTimeout(() => (gPending = false), 1200);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(gTimer);
    };
  }, [router, setRange, refresh, compare, setCompare, collapsed, setCollapsed, setShortcutsOpen]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Link to this view copied');
    } catch {
      toast('Could not copy the link. Copy it from the address bar.', 'error');
    }
  };

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <nav className={`sidebar ${navOpen ? 'open' : ''}`} aria-label="Sections">
        <div className="brand">
          <span className="brand-mark">A</span>
          <span className="brand-text">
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
                <Link key={it.section} href={href} className="nav-link" aria-current={pathname === href ? 'page' : undefined} title={collapsed ? it.label : undefined}>
                  <Icon size={16} />
                  <span className="nav-label">{it.label}</span>
                  {it.partial && <span className="nav-tag" title="Limited data in the current API">Partial</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="nav-group">Display</div>
        <Link href="/wall" className="nav-link" title={collapsed ? 'Ultrawide wall' : undefined}>
          <IconOverview size={16} /> <span className="nav-label">Ultrawide wall</span>
        </Link>
        <div className="sidebar-foot">
          {snap && (
            <div className="sidebar-meta">
              <span>Signed in as {snap.role === 'admin' ? 'admin' : 'viewer'}</span>
              <span>Key access: {snap.keyScope === 'people' ? 'people' : 'summary'}</span>
              <span>People data: {snap.peopleVisible ? 'shown' : { key_scope: 'hidden (summary key)', no_auth: 'hidden (sign-in off)', role: 'hidden (viewer)' }[snap.peopleBlockedBy ?? 'key_scope']}</span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-ghost btn-sm collapse-btn" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'} title={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'}>
              <IconPanel size={15} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm nav-label" onClick={() => setShortcutsOpen(true)}>
              Shortcuts <kbd className="kbd">?</kbd>
            </button>
          </div>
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
            <div className="topbar-actions">
              <button type="button" className="btn search-btn" onClick={() => setCmdk(true)} aria-label="Search analytics">
                <IconSearch size={14} />
                <span className="hide-md" style={{ color: 'var(--ink-2)' }}>Search</span>
                <kbd className="kbd hide-md">⌘K</kbd>
              </button>
              <RangeTabs />
              <CompareToggle />
              <Freshness />
              <button type="button" className="btn btn-icon hide-sm" onClick={copyLink} title="Copy link to this view" aria-label="Copy link to this view">
                <IconLink />
              </button>
              <button type="button" className="btn btn-icon hide-sm" onClick={() => window.print()} title="Export this page as PDF" aria-label="Export this page as PDF">
                <IconPrinter size={15} />
              </button>
            </div>
          </div>
        </header>
        <main className="content" id="main" tabIndex={-1}>
          <div className="print-only" style={{ fontSize: 11, color: '#555' }}>
            AltFit Community Intelligence · {active.label}
            {snap ? ` · data as of ${new Date(snap.data.generated_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST` : ''}
          </div>
          {children}
        </main>
      </div>
      <KpiDrawer />
      <DayPanel />
      {cmdk && <CommandPalette onClose={() => setCmdk(false)} />}
      {shortcutsOpen && <ShortcutSheet onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
