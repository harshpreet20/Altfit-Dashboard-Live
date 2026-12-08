'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, Funnel, HBarList, SegmentedBar, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { KpiCard } from '@/components/Kpi';
import { Card, DataGaps, Stats } from '@/components/ui';
import { kpi, optinFunnel, ratio, totalPeople } from '@/lib/metrics';
import { fmt, humanize } from '@/lib/format';

export default function MembershipPage() {
  const { data } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const p = data.platform;
  const total = totalPeople(data);
  const perMember = ratio(p?.memberships_active, p?.members_total);
  const roles = Object.entries(p?.people_by_role ?? {})
    .map(([label, value]) => ({ label: label === 'community_admin' ? 'Club admin' : humanize(label), value: Number(value) || 0 }))
    .sort((a, b) => b.value - a.value);

  // Cumulative account growth reconstructed backwards from today's total and daily sign-ups.
  const daily = s.values('new_people');
  const cumulative: number[] = [];
  let running = total;
  for (let i = daily.length - 1; i >= 0; i--) {
    cumulative[i] = running;
    running -= daily[i];
  }

  return (
    <>
      <div className="grid grid-kpi">
        <KpiCard def={kpi('members_total')} />
        <KpiCard def={kpi('new_signups')} />
        <KpiCard def={kpi('growth_rate')} />
        <KpiCard def={kpi('active_today')} />
      </div>

      <div className="grid grid-2">
        <ChartCard
          title="Community growth"
          sub="Total accounts at the end of each IST day"
          info="Reconstructed backwards: today's account total minus later sign-ups. Assumes no deleted accounts in the window."
          table={{ headers: ['Day (IST)', 'Accounts'], rows: s.days.map((d, i) => [d, cumulative[i]]), numeric: [false, true] }}
        >
          <TimeSeriesChart days={s.days} series={[{ name: 'Accounts', values: cumulative }]} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Total accounts per day" />
        </ChartCard>
        <ChartCard title="New sign-ups" sub="Daily, all roles" table={s.table([{ key: 'new_people', label: 'Sign-ups' }])}>
          <TimeSeriesChart days={s.days} series={[{ name: 'Sign-ups', values: daily }]} kind="bar" highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily sign-ups" />
        </ChartCard>
      </div>

      <div className="grid grid-3">
        <Card title="Active vs inactive today" sub={`${fmt(total)} accounts`} info="Active = opened AltFit since IST midnight. A 30-day active definition needs monthly actives, not in the API.">
          <SegmentedBar
            ariaLabel="Accounts active today versus not"
            parts={[
              { label: 'Active today', value: p?.active_today ?? 0, color: 'var(--s1)' },
              { label: 'Not active today', value: Math.max(0, total - (p?.active_today ?? 0)), color: 'var(--s-muted)', ink: 'var(--ink)' },
            ]}
          />
          <div className="subtle" style={{ fontSize: 12, marginTop: 10 }}>{fmt(p?.active_now)} active in the last 5 minutes.</div>
        </Card>
        <Card title="Accounts by role" sub="Membership category distribution">
          <HBarList items={roles} ariaLabel="Accounts by role" />
        </Card>
        <Card title="WhatsApp opt-in funnel" sub="All accounts" info="with_phone → asked (opt-in question sent) → said yes.">
          <Funnel steps={optinFunnel(data)} ariaLabel="WhatsApp opt-in funnel" />
          <div className="subtle" style={{ fontSize: 12, marginTop: 8 }}>
            {fmt(data.messages?.optin?.on_whatsapp)} receive WhatsApp updates · {fmt(data.messages?.optin?.said_no)} declined
          </div>
        </Card>
      </div>

      <Stats
        items={[
          { label: 'Members', value: p?.members_total },
          { label: 'All accounts', value: total },
          { label: 'Club memberships', value: p?.memberships_active, note: perMember === null ? undefined : `${perMember.toFixed(2)} per member` },
          { label: 'Active clubs', value: p?.clubs_active },
          { label: 'Sign-ups (30d)', value: p?.new_30d },
          { label: 'Telegram linked', value: data.messages?.telegram_linked },
        ]}
      />

      <DataGaps
        intro="These need data the Dashboard API does not expose today. The source tables already exist in AltFit."
        gaps={[
          { metric: 'Retention cohorts', why: <>Weekly sign-up cohorts × weeks active. Needs per-day activity history; today only <code>profiles.last_active_at</code> (latest visit) is stored, so an activity log or daily active snapshot is required.</> },
          { metric: 'Churn', why: <>Members whose club membership ended. Source: <code>community_memberships.status</code> and <code>removed_reason</code>, by <code>decided_at</code>.</> },
          { metric: 'New vs returning members', why: <>Needs per-day distinct active members (an activity log), not just the latest visit.</> },
          { metric: 'WAU / MAU', why: <><code>count(*) where last_active_at &gt; now() - 7 / 30 days</code> on <code>profiles</code>. A one-line addition to <code>dashboard_snapshot</code>.</> },
        ]}
      />
    </>
  );
}
