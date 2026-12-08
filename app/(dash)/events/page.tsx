'use client';

import { useMemo, useState } from 'react';
import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, HBarList, SegmentedBar, TimeSeriesChart } from '@/components/charts';
import { DataTable, type Column } from '@/components/DataTable';
import { useQueryParam, useSeries } from '@/components/hooks';
import { KpiCard } from '@/components/Kpi';
import { Card, DataGaps, Empty, PeopleLocked, Stats } from '@/components/ui';
import { cancellationRateToday, countBy, fillRate, kpi, ratio, sumBy } from '@/lib/metrics';
import { fmt, fmtDateTime, fmtTime, humanize } from '@/lib/format';
import type { RegistrationRow } from '@/lib/types';

export default function EventsPage() {
  const { data, snap } = useDashboard();
  const s = useSeries();
  const [q] = useQueryParam('q');
  const [club, setClub] = useState<string | null>(null);
  const [game, setGame] = useState<string | null>(null);
  const rows = useMemo(() => data?.registrations_today ?? [], [data]);
  const filtered = useMemo(() => rows.filter((r) => (!club || r.club === club) && (!game || r.game === game)), [rows, club, game]);
  if (!data) return null;
  const r = data.registrations;
  const g = data.games;
  const people = snap?.peopleVisible;

  const active = rows.filter((x) => x.status !== 'cancelled');
  const byGame = countBy(active, (x) => x.game);
  const byClub = countBy(active, (x) => x.club);
  const revenueByGame = sumBy(active.filter((x) => x.payment === 'paid'), (x) => x.game, (x) => Number(x.price) || 0);

  const columns: Column<RegistrationRow>[] = [
    { key: 'at', header: 'Registered (IST)', value: (x) => x.at, render: (x) => <span className="tabular">{fmtTime(x.at)}</span> },
    { key: 'who', header: 'Member', value: (x) => x.who ?? 'Unknown' },
    { key: 'club', header: 'Club', value: (x) => x.club, facet: true },
    { key: 'game', header: 'Game', value: (x) => x.game, facet: true },
    { key: 'starts_at', header: 'Starts', value: (x) => x.starts_at, render: (x) => <span className="tabular">{fmtDateTime(x.starts_at)}</span> },
    { key: 'status', header: 'Status', value: (x) => humanize(x.status), facet: true },
    { key: 'payment', header: 'Payment', value: (x) => humanize(x.payment), facet: true },
    { key: 'price', header: 'Price', value: (x) => (x.price === null ? null : Number(x.price)), render: (x) => fmt(x.price === null ? null : Number(x.price), 'inr'), numeric: true },
    { key: 'how', header: 'Booked', value: (x) => (x.how === 'self' ? 'Self' : 'Added by host'), facet: true },
  ];

  return (
    <>
      <div className="grid grid-kpi">
        <KpiCard def={kpi('registrations')} />
        <KpiCard def={kpi('games_today')} />
        <KpiCard def={kpi('revenue')} />
        <KpiCard def={kpi('new_signups')} />
      </div>

      <Stats
        items={[
          { label: 'Games today', value: g?.today, note: `${fmt(g?.live_now)} live now` },
          { label: 'Upcoming (7 days)', value: g?.upcoming_7d },
          { label: 'Capacity today', value: g?.today_capacity, note: `${fmt(g?.today_seats_taken)} seats taken` },
          { label: 'Fill rate today', value: fillRate(data), unit: 'pct' },
          { label: 'Registered today', value: r?.today, note: `${fmt(r?.today_self_booked)} self-booked` },
          { label: 'Checked in today', value: r?.checked_in_today, info: 'Registrations marked checked in or attended today.' },
          { label: 'Cancellation rate', value: cancellationRateToday(data), unit: 'pct', info: 'Cancelled today / (kept + cancelled today).' },
          { label: 'Payment holds open', value: r?.holds_open_now, info: 'Seats held awaiting payment right now.' },
        ]}
      />

      <div className="grid grid-21">
        <ChartCard title="Registrations over time" sub="Daily, last 14 days" table={s.table([{ key: 'registrations', label: 'Registrations' }])}>
          <TimeSeriesChart days={s.days} series={[{ name: 'Registrations', values: s.values('registrations') }]} kind="bar" highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily registrations" />
        </ChartCard>
        <Card title="Today's seat outcome" sub="Registrations made today">
          <SegmentedBar
            ariaLabel="Today's registrations by outcome"
            parts={[
              { label: 'Paid', value: r?.today_paid ?? 0, color: 'var(--s1)' },
              { label: 'Unpaid', value: Math.max(0, (r?.today ?? 0) - (r?.today_paid ?? 0)), color: 'var(--s3)' },
              { label: 'Cancelled', value: r?.cancelled_today ?? 0, color: 'var(--s2)' },
            ]}
          />
          <div className="subtle" style={{ fontSize: 12, marginTop: 12 }}>
            Attendance today: {fmt(r?.checked_in_today)} checked in of {fmt(g?.today_seats_taken)} seats taken ({fmt(ratio(r?.checked_in_today, g?.today_seats_taken), 'pct')}).
          </div>
        </Card>
      </div>

      <div className="section-head">
        <h2>Today&apos;s games, drill-down</h2>
        <p>Click a game or club to filter the registration list.</p>
      </div>
      {people ? (
        <>
          <div className="grid grid-3">
            <Card title="Most popular games" sub="Active registrations today">
              {byGame.length ? <HBarList items={byGame} onSelect={setGame} selected={game} ariaLabel="Registrations by game" /> : <Empty title="No registrations yet today" />}
            </Card>
            <Card title="Participation by club" sub="Active registrations today">
              {byClub.length ? <HBarList items={byClub} onSelect={setClub} selected={club} color="var(--s3)" ariaLabel="Registrations by club" /> : <Empty title="No registrations yet today" />}
            </Card>
            <Card title="Paid value by game" sub="Seat price of paid registrations today">
              {revenueByGame.length ? <HBarList items={revenueByGame} unit="inr" onSelect={setGame} selected={game} color="var(--s7)" ariaLabel="Paid value by game" /> : <Empty title="No paid registrations yet today" />}
            </Card>
          </div>
          <Card title="Registrations today" sub="Includes registrations cancelled today" bodyClass="">
            <DataTable
              title="Registrations today"
              rows={filtered}
              columns={columns}
              initialSort={{ key: 'at', dir: 'desc' }}
              initialQuery={q}
              externalFilters={[
                ...(club ? [{ label: `Club: ${club}`, onClear: () => setClub(null) }] : []),
                ...(game ? [{ label: `Game: ${game}`, onClear: () => setGame(null) }] : []),
              ]}
              onClearExternal={() => { setClub(null); setGame(null); }}
              emptyTitle="No registrations yet today"
              emptyText="Rows appear as members book seats during the IST day."
            />
          </Card>
        </>
      ) : (
        <Card title="Registrations today"><PeopleLocked what="Per-game drill-down" /></Card>
      )}

      <DataGaps
        intro="The API exposes today's games and 14 days of registration totals. These need a history endpoint:"
        gaps={[
          { metric: 'Completed events, past attendance', why: <>Past games and check-ins by day. Source exists: <code>community_bookings</code>, <code>community_booking_attendees.status</code>.</> },
          { metric: 'Event leaderboard beyond today', why: <>Per-game registrations, attendance and revenue over a period. Needs a per-booking aggregate in <code>dashboard_snapshot</code>.</> },
          { metric: 'Revenue by event (history)', why: <>Join <code>community_event_payments.booking_id</code> to bookings, grouped by game.</> },
        ]}
      />
    </>
  );
}
