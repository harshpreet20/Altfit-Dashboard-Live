'use client';

import Link from 'next/link';
import { useDashboard } from '@/components/DashboardProvider';
import { KpiGrid } from '@/components/Kpi';
import { ChartCard, Funnel, Legend, SERIES, SegmentedBar, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { Card, StatusPill, Stats } from '@/components/ui';
import { deliveryRates, fillRate, integrationHealth, outreachFunnel, RANGES } from '@/lib/metrics';
import { fmt } from '@/lib/format';

export default function OverviewPage() {
  const { data, range } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const rangeLabel = RANGES.find((r) => r.key === range)!.label.toLowerCase();
  const health = integrationHealth(data);
  const rates = deliveryRates(data.messages?.delivery_today);
  const fr = fillRate(data);

  return (
    <>
      <KpiGrid />

      <div className="grid grid-21">
        <ChartCard
          title="Game registrations"
          sub={`Daily seats booked, last 14 days · ${range === '14d' || range === '30d' ? 'full window' : `shaded: ${rangeLabel}`}`}
          info="Registrations by the IST day they were made, excluding ones since cancelled."
          table={s.table([{ key: 'registrations', label: 'Registrations' }])}
        >
          <TimeSeriesChart days={s.days} series={[{ name: 'Registrations', values: s.values('registrations') }]} kind="bar" height={330} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily game registrations, last 14 days" />
        </ChartCard>

        <Card title="Today at a glance" sub="IST day so far" info="Point-in-time counters from the live snapshot. Not affected by the date filter.">
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              <div className="stat-label" style={{ marginBottom: 6 }}>Seat fill across {fmt(data.games?.today)} games</div>
              <SegmentedBar
                ariaLabel="Seats taken versus open today"
                parts={[
                  { label: 'Taken', value: data.games?.today_seats_taken ?? 0, color: 'var(--s1)' },
                  { label: 'Open', value: Math.max(0, (data.games?.today_capacity ?? 0) - (data.games?.today_seats_taken ?? 0)), color: 'var(--s-muted)', ink: 'var(--ink)' },
                ]}
              />
              <div className="subtle" style={{ fontSize: 12, marginTop: 4 }}>Fill rate {fmt(fr, 'pct')}</div>
            </div>
            <Stats
              items={[
                { label: 'Registered', value: data.registrations?.today, note: `${fmt(data.registrations?.last_hour)} in the last hour` },
                { label: 'Paid', value: data.registrations?.today_paid },
                { label: 'Checked in', value: data.registrations?.checked_in_today },
                { label: 'Cancelled', value: data.registrations?.cancelled_today },
                { label: 'Revenue', value: data.revenue?.today?.amount, unit: 'inr', note: `${fmt(data.revenue?.today?.count)} payments` },
                { label: 'WA delivered', value: rates.delivered, unit: 'pct', note: `${fmt(data.messages?.delivery_today?.sent)} sent` },
              ]}
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-3">
        <ChartCard
          title="Revenue"
          sub="Daily, last 14 days"
          info="Paid game payments plus paid club dues, gross."
          table={s.table([{ key: 'revenue', label: 'Revenue (INR)' }])}
        >
          <TimeSeriesChart days={s.days} series={[{ name: 'Revenue', values: s.values('revenue') }]} unit="inr" kind="line" height={200} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily revenue, last 14 days" />
        </ChartCard>

        <ChartCard
          title="Messages"
          sub="WhatsApp and Telegram, last 14 days"
          info="Sent: outbound messages with status sent. Received: inbound button taps and typed replies."
          table={s.table([{ key: 'messages_sent', label: 'Sent' }, { key: 'messages_in', label: 'Received' }])}
        >
          <Legend items={[{ name: 'Sent', color: SERIES[0] }, { name: 'Received', color: SERIES[1] }]} />
          <TimeSeriesChart days={s.days} series={[{ name: 'Sent', values: s.values('messages_sent') }, { name: 'Received', values: s.values('messages_in') }]} height={176} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Messages sent and received per day" />
        </ChartCard>

        <Card title="Outreach conversion" sub="Rolling 7 days" info="Fill engine, comeback and weekend invites: people reached, who clicked, who booked.">
          <Funnel steps={outreachFunnel(data, '7d')} ariaLabel="Outreach funnel, last 7 days" />
          <div className="subtle" style={{ fontSize: 12, marginTop: 10 }}>
            Spend ₹{fmt(data.outreach?.['7d']?.spend ?? 0, 'int')} · <Link href="/automation" style={{ color: 'var(--accent-ink)' }}>By flow →</Link>
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card title="Integration health" sub="Derived from webhook recency, failures, budget and templates" actions={<Link className="btn btn-ghost btn-sm" href="/integrations">Details</Link>}>
          {health.map((h) => (
            <div className="health-row" key={h.id}>
              <span className="health-name">{h.label}</span>
              <StatusPill status={h.status} />
              <span className="health-detail">{h.detail}</span>
            </div>
          ))}
        </Card>
        <Card title="Ecosystem" sub="Current totals">
          <Stats
            items={[
              { label: 'Active clubs', value: data.platform?.clubs_active },
              { label: 'Club memberships', value: data.platform?.memberships_active, info: 'Active community_memberships rows. One person can belong to several clubs.' },
              { label: 'Vendors', value: data.platform?.people_by_role?.vendor, info: 'Accounts with the vendor role.' },
              { label: 'Club admins', value: data.platform?.people_by_role?.community_admin },
              { label: 'Games next 7 days', value: data.games?.upcoming_7d },
              { label: 'WhatsApp opted in', value: data.messages?.optin?.on_whatsapp },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
