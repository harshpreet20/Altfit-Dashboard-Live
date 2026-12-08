'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, Funnel, HBarList, Legend, SERIES, TimeSeriesChart } from '@/components/charts';
import { DataTable, type Column } from '@/components/DataTable';
import { useSeries } from '@/components/hooks';
import { Card, DataGaps, Stats } from '@/components/ui';
import { outreachFunnel, ratio } from '@/lib/metrics';
import { fmt, humanize } from '@/lib/format';

interface FlowRow {
  flow: string;
  reached: number;
  booked: number;
}

export default function AutomationPage() {
  const { data } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const o = data.outreach;
  const t = o?.today;
  const w = o?.['7d'];
  const flows: FlowRow[] = Object.entries(o?.by_flow_7d ?? {}).map(([flow, v]) => ({ flow, reached: Number(v.reached) || 0, booked: Number(v.booked) || 0 }));
  const executedToday = (t?.reached ?? 0) + (t?.held_back ?? 0) + (t?.simulated ?? 0);

  const columns: Column<FlowRow>[] = [
    { key: 'flow', header: 'Flow', value: (r) => humanize(r.flow) },
    { key: 'reached', header: 'Reached', value: (r) => r.reached, numeric: true },
    { key: 'booked', header: 'Booked', value: (r) => r.booked, numeric: true },
    { key: 'rate', header: 'Booked / reached', value: (r) => ratio(r.booked, r.reached), render: (r) => fmt(ratio(r.booked, r.reached), 'pct'), numeric: true },
  ];

  return (
    <>
      <div className="banner info">
        <div>
          <div className="banner-title">AltFit&apos;s automation is the outreach engine</div>
          <div className="muted">
            The fill engine, comeback nudges (7, 14, 30 days), usual-slot and weekend invites run automatically and are reported here. AltFit has no
            separate &ldquo;agent&rdquo; runtime with execution logs; <code>vendor_agents</code> is vendor staff access, not automation.
          </div>
        </div>
      </div>

      <Stats
        items={[
          { label: 'Decisions today', value: executedToday, info: 'Contacts the engine processed today: sent + held back (control group) + simulated.' },
          { label: 'Sent today', value: t?.reached },
          { label: 'Held back today', value: t?.held_back, info: 'Holdout group kept back on purpose to measure lift.' },
          { label: 'Booked today', value: t?.booked },
          { label: 'Reached (7d)', value: w?.reached },
          { label: 'Booked (7d)', value: w?.booked, note: `${fmt(ratio(w?.booked, w?.reached), 'pct')} of reached` },
          { label: 'Spend (7d)', value: w?.spend, unit: 'inr2' },
          { label: 'Cost per booking (7d)', value: ratio(w?.spend, w?.booked), unit: 'inr2', na: 'No bookings' },
          { label: 'Send mode', value: null, na: `${humanize(data.messages?.settings?.send_mode ?? 'unknown')}${data.messages?.settings?.paused ? ' · paused' : ''}` },
        ]}
      />

      <div className="grid grid-21">
        <ChartCard title="Engine activity over time" sub="People reached and bookings that followed, per day" table={s.table([{ key: 'reached', label: 'Reached' }, { key: 'booked_after_reach', label: 'Booked after reach' }])}>
          <Legend items={[{ name: 'Reached', color: SERIES[0] }, { name: 'Booked after reach', color: SERIES[2] }]} />
          <TimeSeriesChart days={s.days} series={[{ name: 'Reached', values: s.values('reached') }, { name: 'Booked after reach', values: s.values('booked_after_reach'), color: SERIES[2] }]} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Outreach reached and booked per day" />
        </ChartCard>
        <Card title="Today's funnel" sub="Reached → clicked → booked">
          <Funnel steps={outreachFunnel(data, 'today')} ariaLabel="Outreach funnel today" />
          <div style={{ marginTop: 14 }}>
            <div className="stat-label" style={{ marginBottom: 6 }}>Channel mix (7d)</div>
            <HBarList items={Object.entries(o?.by_channel_7d ?? {}).map(([k, v]) => ({ label: humanize(k), value: Number(v) || 0 }))} ariaLabel="Outreach by channel" />
          </div>
        </Card>
      </div>

      <Card title="Flow performance" sub="Rolling 7 days" bodyClass="">
        <DataTable title="Flow performance" rows={flows} columns={columns} initialSort={{ key: 'booked', dir: 'desc' }} emptyTitle="No outreach in the last 7 days" />
      </Card>

      <DataGaps
        intro="Requested automation metrics that the API cannot answer:"
        gaps={[
          { metric: 'Execution history table', why: <>Per-contact rows exist in <code>engage_contacts</code>; today only the people-scope <code>pushed_today</code> / <code>messaged_today</code> lists are exposed (see Message log).</> },
          { metric: 'Failed executions, run time', why: <>Engine runs are not logged with duration or failure state. Needs a run log table written by the engine.</> },
          { metric: 'API usage', why: <><code>api_rate_events</code> exists but is not exposed.</> },
        ]}
      />
    </>
  );
}
