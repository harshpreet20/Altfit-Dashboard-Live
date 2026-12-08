'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { KpiCard } from '@/components/Kpi';
import { Card, DataGaps, Stats } from '@/components/ui';
import { kpi, revenueStats, windowSum } from '@/lib/metrics';
import { fmt } from '@/lib/format';

export default function RevenuePage() {
  const { data, range } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const st = revenueStats(data, range);
  const rev = s.values('revenue');
  const regs = s.values('registrations');
  const w7 = windowSum(data, 'revenue', '7d');

  // Revenue per registration, a daily ticket-size proxy (both series are IST calendar days).
  const perReg = rev.map((v, i) => (regs[i] ? v / regs[i] : 0));

  return (
    <>
      <div className="grid grid-kpi">
        <KpiCard def={kpi('revenue')} />
        <div className="card card-pad">
          <div className="kpi-label">Transactions</div>
          <div className={`kpi-value ${st.transactions === null ? 'na' : ''}`} style={{ marginTop: 6 }}>
            {st.transactions === null ? 'Not available for 14 days' : fmt(st.transactions)}
          </div>
          <div className="kpi-foot" style={{ marginTop: 6 }}>{st.basis ?? 'Counts exist for today, 7 and 30 days'}</div>
        </div>
        <div className="card card-pad">
          <div className="kpi-label">Average transaction</div>
          <div className={`kpi-value ${st.avgTicket === null ? 'na' : ''}`} style={{ marginTop: 6 }}>
            {st.avgTicket === null ? (st.transactions === 0 ? 'No payments yet' : 'Not available for 14 days') : fmt(st.avgTicket, 'inr')}
          </div>
          <div className="kpi-foot" style={{ marginTop: 6 }}>Amount / payments{st.basis ? ` · ${st.basis}` : ''}</div>
        </div>
        <div className="card card-pad">
          <div className="kpi-label">Gross vs net</div>
          <div className="kpi-value na" style={{ marginTop: 6 }}>Gross only</div>
          <div className="kpi-foot" style={{ marginTop: 6 }}>Refunds and fees are not in the API yet</div>
        </div>
      </div>

      <ChartCard title="Revenue over time" sub="Daily gross revenue, last 14 days" table={s.table([{ key: 'revenue', label: 'Revenue (INR)' }, { key: 'registrations', label: 'Registrations' }])}>
        <TimeSeriesChart days={s.days} series={[{ name: 'Revenue', values: rev }]} unit="inr" kind="bar" highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily revenue" />
      </ChartCard>

      <div className="grid grid-2">
        <Card title="Period comparison" sub="Calendar weeks, IST" info="This week = last 7 IST days including today; previous = the 7 before.">
          <Stats
            items={[
              { label: 'Last 7 days', value: w7.value, unit: 'inr' },
              { label: 'Previous 7 days', value: w7.previous, unit: 'inr' },
              { label: 'Change', value: w7.value !== null && w7.previous ? (w7.value - w7.previous) / w7.previous : null, unit: 'pct', na: 'n/a' },
            ]}
          />
          <div style={{ marginTop: 12 }}>
            <Stats
              items={[
                { label: 'Today', value: data.revenue?.today?.amount, unit: 'inr', note: `${fmt(data.revenue?.today?.count)} payments` },
                { label: 'Rolling 7 days', value: data.revenue?.['7d']?.amount, unit: 'inr', note: `${fmt(data.revenue?.['7d']?.count)} payments` },
                { label: 'Rolling 30 days', value: data.revenue?.['30d']?.amount, unit: 'inr', note: `${fmt(data.revenue?.['30d']?.count)} payments` },
              ]}
            />
          </div>
        </Card>
        <ChartCard
          title="Revenue per registration"
          sub="Daily revenue / daily registrations"
          info="A ticket-size proxy. Payments and registrations can fall on different days, so read trends, not single days."
          table={{ headers: ['Day (IST)', 'INR per registration'], rows: s.days.map((d, i) => [d, Math.round(perReg[i])]), numeric: [false, true] }}
        >
          <TimeSeriesChart days={s.days} series={[{ name: 'Per registration', values: perReg }]} unit="inr" height={210} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Revenue per registration" />
        </ChartCard>
      </div>

      <DataGaps
        intro="Only gross paid totals and a daily series are exposed. Every item below has a source table in AltFit and needs a field added to dashboard_snapshot (see docs/API-GAPS.md)."
        gaps={[
          { metric: 'Net revenue, refunds', why: <><code>community_event_refunds</code> (amount, status, processed_at).</> },
          { metric: 'Platform fees', why: <><code>store_fee_rates</code> applied to payments; fee per payment is not stored today.</> },
          { metric: 'Event vs membership revenue', why: <>Split already in the SQL: <code>community_event_payments</code> (games) vs <code>community_ledger_payments</code> (dues). Expose separately.</> },
          { metric: 'Vendor revenue, commission', why: <><code>purchases.amount</code>, <code>purchases.community_commission_amount</code>.</> },
          { metric: 'Revenue by community', why: <>Both payment tables carry <code>community_id</code>.</> },
          { metric: 'Revenue by payment method', why: <><code>community_event_payments.provider</code>, <code>community_booking_attendees.payment_method</code>.</> },
          { metric: 'Payment success vs failure', why: <><code>community_event_payments.status</code> (non-paid rows).</> },
          { metric: 'Transaction table', why: <>Per-payment rows. Would need a people-scope list (masked names, like <code>registrations_today</code>).</> },
        ]}
      />
    </>
  );
}
