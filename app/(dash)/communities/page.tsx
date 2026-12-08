'use client';

import { useMemo, useState } from 'react';
import { useDashboard } from '@/components/DashboardProvider';
import { DataTable, type Column } from '@/components/DataTable';
import { Card, DataGaps, PeopleLocked, Stats } from '@/components/ui';
import { HBarList } from '@/components/charts';
import { fmt } from '@/lib/format';

interface ClubRow {
  club: string;
  registrations: number;
  paid: number;
  cancelled: number;
  games: number;
  paidValue: number;
  selfBooked: number;
}

export default function CommunitiesPage() {
  const { data, snap } = useDashboard();
  const [sel, setSel] = useState<string | null>(null);

  const clubs = useMemo<ClubRow[]>(() => {
    const m = new Map<string, ClubRow & { gameSet: Set<string> }>();
    for (const r of data?.registrations_today ?? []) {
      const k = r.club ?? 'Unknown';
      const row = m.get(k) ?? { club: k, registrations: 0, paid: 0, cancelled: 0, games: 0, paidValue: 0, selfBooked: 0, gameSet: new Set<string>() };
      if (r.status === 'cancelled') row.cancelled += 1;
      else {
        row.registrations += 1;
        if (r.how === 'self') row.selfBooked += 1;
      }
      if (r.payment === 'paid') {
        row.paid += 1;
        row.paidValue += Number(r.price) || 0;
      }
      if (r.game) row.gameSet.add(`${r.game}|${r.starts_at}`);
      m.set(k, row);
    }
    return [...m.values()].map(({ gameSet, ...rest }) => ({ ...rest, games: gameSet.size }));
  }, [data]);

  if (!data) return null;

  const columns: Column<ClubRow>[] = [
    { key: 'club', header: 'Club', value: (r) => r.club },
    { key: 'registrations', header: 'Registrations', value: (r) => r.registrations, numeric: true },
    { key: 'games', header: 'Games with sign-ups', value: (r) => r.games, numeric: true },
    { key: 'paid', header: 'Paid', value: (r) => r.paid, numeric: true },
    { key: 'paidValue', header: 'Paid value', value: (r) => r.paidValue, render: (r) => fmt(r.paidValue, 'inr'), numeric: true },
    { key: 'selfBooked', header: 'Self-booked', value: (r) => r.selfBooked, numeric: true },
    { key: 'cancelled', header: 'Cancelled', value: (r) => r.cancelled, numeric: true },
  ];

  return (
    <>
      <div className="banner info">
        <div>
          <div className="banner-title">Per-club comparison is limited to today&apos;s registrations</div>
          <div className="muted">
            The Dashboard API reports platform totals, not per-community figures. This view groups today&apos;s registration list by club. A full
            community leaderboard (members, active members, events hosted, revenue, growth) needs a <code>by_community</code> block in the API; the
            proposed SQL is in docs/API-GAPS.md.
          </div>
        </div>
      </div>

      <Stats
        items={[
          { label: 'Active clubs', value: data.platform?.clubs_active },
          { label: 'Club memberships', value: data.platform?.memberships_active },
          { label: 'Clubs with sign-ups today', value: snap?.peopleVisible ? clubs.filter((c) => c.registrations > 0).length : null, na: 'Admin only' },
        ]}
      />

      {snap?.peopleVisible ? (
        <div className="grid grid-21">
          <Card title="Community performance today" sub="Sortable; click a column header" bodyClass="">
            <DataTable
              title="Community performance today"
              rows={sel ? clubs.filter((c) => c.club === sel) : clubs}
              columns={columns}
              initialSort={{ key: 'registrations', dir: 'desc' }}
              externalFilters={sel ? [{ label: `Club: ${sel}`, onClear: () => setSel(null) }] : []}
              onClearExternal={() => setSel(null)}
              emptyTitle="No registrations yet today"
            />
          </Card>
          <Card title="Registrations by club" sub="Click to focus">
            <HBarList items={clubs.map((c) => ({ label: c.club, value: c.registrations }))} onSelect={setSel} selected={sel} ariaLabel="Registrations by club" />
          </Card>
        </div>
      ) : (
        <Card title="Community performance today"><PeopleLocked what="The per-club breakdown" /></Card>
      )}

      <DataGaps
        intro="Fields requested for the community module and where they would come from:"
        gaps={[
          { metric: 'Total / active members per club', why: <><code>community_memberships</code> (status = active) joined to <code>profiles.last_active_at</code>.</> },
          { metric: 'Events hosted', why: <><code>community_bookings</code> by <code>community_id</code>, scheduled in range, not deleted or cancelled.</> },
          { metric: 'Participation rate', why: <>Seats taken / capacity per club from bookings and attendees.</> },
          { metric: 'Revenue generated', why: <><code>community_event_payments.community_id</code> + <code>community_ledger_payments.community_id</code>.</> },
          { metric: 'Growth %', why: <><code>community_memberships.joined_at</code> in range vs before.</> },
          { metric: 'Engagement score', why: <>Needs an agreed formula; AltFit already ranks clubs in <code>community_rank_snapshot</code>, which could be exposed instead.</> },
        ]}
      />
    </>
  );
}
