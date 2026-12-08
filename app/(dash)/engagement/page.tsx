'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, Funnel, Heatmap, HBarList, Legend, SERIES, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { KpiCard } from '@/components/Kpi';
import { Card, DataGaps, Stats } from '@/components/ui';
import { kpi, outreachFunnel, ratio, windowSum } from '@/lib/metrics';
import { fmt, humanize } from '@/lib/format';

export default function EngagementPage() {
  const { data, range } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const m = data.messages;
  const sent = windowSum(data, 'messages_sent', range);
  const recv = windowSum(data, 'messages_in', range);
  const reached = windowSum(data, 'reached', range);
  const booked = windowSum(data, 'booked_after_reach', range);
  const flows = Object.entries(data.outreach?.by_flow_7d ?? {})
    .map(([flow, v]) => ({ label: humanize(flow), value: Number(v.booked) || 0, note: `${v.reached} reached` }))
    .sort((a, b) => b.value - a.value);

  return (
    <>
      <div className="grid grid-kpi">
        <KpiCard def={kpi('active_today')} />
        <KpiCard def={kpi('daily_active_rate')} />
        <KpiCard def={kpi('registrations')} />
        <div className="card card-pad">
          <div className="kpi-label">Messages exchanged</div>
          <div className={`kpi-value ${sent.value === null ? 'na' : ''}`} style={{ marginTop: 6 }}>
            {sent.value === null ? 'Not available for 30 days' : fmt((sent.value ?? 0) + (recv.value ?? 0))}
          </div>
          <div className="kpi-foot" style={{ marginTop: 6 }}>
            {sent.value === null ? 'Daily history covers 14 days' : `${fmt(sent.value)} sent · ${fmt(recv.value)} received`}
          </div>
        </div>
      </div>

      <Stats
        items={[
          { label: 'Active now', value: data.platform?.active_now, note: 'last 5 minutes' },
          { label: 'Open conversations', value: m?.conversations?.open_24h, note: 'replied in last 24h', info: 'WhatsApp sessions with an inbound message in the last 24 hours (the free-reply window).' },
          { label: 'Live conversations', value: m?.conversations?.live_15m, note: 'last 15 minutes' },
          { label: 'Replies today', value: m?.inbound_today?.messages, note: `${fmt(m?.inbound_today?.people)} people` },
          { label: 'Reply rate', value: ratio(recv.value, sent.value), unit: 'pct', note: 'received / sent in range', na: 'n/a for 30d' },
          { label: 'Reach → booking', value: ratio(booked.value, reached.value), unit: 'pct', note: 'booked after outreach', na: 'n/a' },
        ]}
      />

      <div className="grid grid-21">
        <ChartCard
          title="Activity heatmap"
          sub="Each row shaded against its own 14-day peak"
          info="Shows which days were busy across registrations, sign-ups, messages and outreach. Rows use different units, so compare across days, not rows."
          table={s.table([
            { key: 'registrations', label: 'Registrations' },
            { key: 'new_people', label: 'Sign-ups' },
            { key: 'messages_sent', label: 'Messages sent' },
            { key: 'messages_in', label: 'Replies' },
            { key: 'reached', label: 'Reached' },
            { key: 'booked_after_reach', label: 'Booked after reach' },
          ])}
        >
          <Heatmap
            columns={s.days}
            ariaLabel="Daily activity heatmap"
            rows={[
              { label: 'Registrations', values: s.values('registrations') },
              { label: 'Sign-ups', values: s.values('new_people') },
              { label: 'Messages sent', values: s.values('messages_sent') },
              { label: 'Replies', values: s.values('messages_in') },
              { label: 'Reached', values: s.values('reached') },
              { label: 'Booked after reach', values: s.values('booked_after_reach') },
              { label: 'Revenue', values: s.values('revenue'), unit: 'inr' },
            ]}
          />
        </ChartCard>
        <Card title="Engagement funnel" sub="Outreach, rolling 7 days">
          <Funnel steps={outreachFunnel(data, '7d')} ariaLabel="Outreach engagement funnel" />
          <div className="subtle" style={{ fontSize: 12, marginTop: 10 }}>
            Declined {fmt(data.outreach?.['7d']?.declined)} · Channels:{' '}
            {Object.entries(data.outreach?.by_channel_7d ?? {}).map(([k, v]) => `${humanize(k)} ${v}`).join(', ') || '–'}
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <ChartCard title="Conversation volume" sub="Messages sent and replies received per day" table={s.table([{ key: 'messages_sent', label: 'Sent' }, { key: 'messages_in', label: 'Received' }])}>
          <Legend items={[{ name: 'Sent', color: SERIES[0] }, { name: 'Received', color: SERIES[1] }]} />
          <TimeSeriesChart days={s.days} series={[{ name: 'Sent', values: s.values('messages_sent') }, { name: 'Received', values: s.values('messages_in') }]} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Messages sent and received" />
        </ChartCard>
        <Card title="Bookings by outreach flow" sub="Rolling 7 days, ranked by bookings">
          <HBarList items={flows} color="var(--s3)" ariaLabel="Bookings by flow" />
        </Card>
      </div>

      <DataGaps
        intro="True engagement metrics need activity history:"
        gaps={[
          { metric: 'WAU, MAU, DAU/MAU', why: <>Counts on <code>profiles.last_active_at</code> over 7 and 30 days; trivially added to <code>dashboard_snapshot</code>. Historical trends need a daily snapshot.</> },
          { metric: 'Repeat participation', why: <>Members with 2+ registrations in a period, from <code>community_booking_attendees</code>.</> },
          { metric: 'Member engagement score', why: <>Needs an agreed definition (e.g. weighted games, replies, visits). Not invented here.</> },
          { metric: 'Community interactions', why: <><code>community_posts</code>, <code>dm_messages</code>, <code>friendships</code> exist but are not exposed.</> },
          { metric: 'Activity distribution', why: <>Registrations per member histogram, from <code>community_booking_attendees</code>.</> },
        ]}
      />
    </>
  );
}
