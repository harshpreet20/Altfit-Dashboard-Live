'use client';

import type { ReactNode } from 'react';
import { useDashboard } from './DashboardProvider';
import { SkeletonPage } from './ui';
import { fmtAgo } from '@/lib/format';

const RECOVERY: Record<string, { title: string; steps: ReactNode }> = {
  not_configured: {
    title: 'Dashboard API key not configured',
    steps: (
      <>
        Create a key in AltFit <b>Admin &gt; Channels &gt; Dashboard API</b> (platform admin with 2FA), then set <code>ALTFIT_DASHBOARD_KEY</code> on this
        dashboard&apos;s server and redeploy. Use a <code>people</code>-scope key to enable the message log and registration tables.
      </>
    ),
  },
  unauthorized: {
    title: 'The AltFit API rejected the key',
    steps: <>The key was revoked or mistyped. Issue a new one in AltFit Admin &gt; Channels &gt; Dashboard API and update <code>ALTFIT_DASHBOARD_KEY</code>.</>,
  },
  rate_limited: { title: 'Rate limited by the AltFit API', steps: <>Too many requests for this key. The dashboard backs off automatically and retries.</> },
  upstream_unavailable: { title: 'AltFit API temporarily unavailable', steps: <>The API returned an error. It normally recovers within a minute; the dashboard keeps retrying.</> },
  network: { title: 'Could not reach AltFit', steps: <>Check this server&apos;s outbound network access to www.altfit.org, then retry.</> },
  bad_response: { title: 'Unexpected response from AltFit', steps: <>The API answered in an unexpected shape. If this persists, the API contract may have changed.</> },
};

/** Loading, error and staleness states shared by every page. */
export function Gate({ children }: { children: ReactNode }) {
  const { snap, error, loading, refresh, refetching, lastSuccessAt } = useDashboard();

  if (loading && !snap) return <SkeletonPage />;

  if (!snap && error) {
    const r = RECOVERY[error.code] ?? { title: 'Something went wrong', steps: error.message };
    return (
      <div className="card" style={{ padding: '40px 28px', maxWidth: 640 }}>
        <div className="empty-title" style={{ fontSize: 16 }}>{r.title}</div>
        <p className="muted" style={{ margin: '6px 0 14px' }}>{r.steps}</p>
        <p className="subtle" style={{ fontSize: 12, margin: '0 0 16px' }}>Detail: {error.message}</p>
        <button type="button" className="btn" onClick={refresh} disabled={refetching}>{refetching ? 'Retrying…' : 'Retry now'}</button>
      </div>
    );
  }

  return (
    <>
      {(snap?.stale || (error && snap)) && (
        <div className="banner warn" role="status">
          <div>
            <div className="banner-title">Showing the last good snapshot</div>
            <div className="muted">
              {error?.message ?? 'The AltFit API did not answer the latest refresh.'} Data last confirmed {fmtAgo(new Date(lastSuccessAt ?? Date.now()).toISOString())}.
            </div>
          </div>
          <div className="banner-actions">
            <button type="button" className="btn btn-sm" onClick={refresh} disabled={refetching}>Retry</button>
          </div>
        </div>
      )}
      {children}
    </>
  );
}
