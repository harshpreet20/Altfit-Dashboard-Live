'use client';

import { useDashboard } from '@/components/DashboardProvider';
import { ChartCard, Funnel, HBarList, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { Card, DataGaps, StatusPill, Stats } from '@/components/ui';
import { budgetUse, deliveryFunnel, deliveryRates, integrationHealth } from '@/lib/metrics';
import { fmt, fmtAgo, fmtDateTime, humanize } from '@/lib/format';

export default function IntegrationsPage() {
  const { data, snap } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const m = data.messages;
  const today = deliveryRates(m?.delivery_today);
  const week = deliveryRates(m?.delivery_7d);
  const health = integrationHealth(data);
  const hits = Object.entries(m?.webhook?.hits_24h ?? {}).map(([k, v]) => ({ label: humanize(k), value: Number(v) || 0 }));
  const byChannelStatus = Object.entries(m?.today_by_channel_status ?? {}).map(([k, v]) => ({ label: humanize(k.replace(':', ' · ')), value: Number(v) || 0 }));
  const use = budgetUse(data);

  return (
    <>
      <div className="grid grid-21">
        <Card title="Channel health" sub="Status per connected channel">
          {health.map((h) => (
            <div className="health-row" key={h.id}>
              <span className="health-name">{h.label}</span>
              <StatusPill status={h.status} />
              <span className="health-detail">{h.detail}</span>
            </div>
          ))}
        </Card>
        <Card title="AltFit Dashboard API" sub="Measured by this dashboard's server" info="Latency of the last upstream call from this server. Cached responses reuse the last measurement.">
          <Stats
            items={[
              { label: 'Response time', value: snap?.upstreamLatencyMs, unit: 'ms' },
              { label: 'Snapshot age', value: null, na: fmtAgo(data.generated_at) },
              { label: 'Key scope', value: null, na: snap?.keyScope ?? '–' },
            ]}
          />
          <p className="subtle" style={{ fontSize: 12, margin: '10px 0 0' }}>
            Uptime history is not tracked: the API keeps no record of its own availability. Add an external monitor if you need an uptime figure.
          </p>
        </Card>
      </div>

      <ApiFeeds />

      <div className="section-head"><h2>WhatsApp (AiSensy)</h2><p>Delivery receipts arrive through AiSensy&apos;s webhook.</p></div>
      <Stats
        items={[
          { label: 'Sent today', value: m?.delivery_today?.sent },
          { label: 'Delivered today', value: today.delivered, unit: 'pct', note: `${fmt(m?.delivery_today?.delivered)} messages` },
          { label: 'Read today', value: today.read, unit: 'pct', note: `${fmt(m?.delivery_today?.read)} messages` },
          { label: 'Failed today', value: m?.delivery_today?.failed, note: `${fmt(today.failed, 'pct')} of sent` },
          { label: 'Held for budget', value: m?.delivery_today?.held_for_budget },
          { label: 'Spend today', value: m?.spend_today, unit: 'inr2', note: use === null ? 'no budget set' : `${fmt(use, 'pct')} of ₹${fmt(m?.settings?.daily_budget_rupees)} budget` },
          { label: 'Received today', value: m?.inbound_today?.messages, note: `${fmt(m?.inbound_today?.button_taps)} taps · ${fmt(m?.inbound_today?.typed)} typed` },
          { label: 'Templates approved', value: m?.templates?.approved, note: `of ${fmt(m?.templates?.total)}` },
        ]}
      />

      <div className="grid grid-3">
        <Card title="Delivery funnel, today" sub="Of messages sent">
          <Funnel steps={deliveryFunnel(m?.delivery_today)} ariaLabel="WhatsApp delivery funnel today" />
        </Card>
        <Card title="Delivery funnel, 7 days" sub={`Delivered ${fmt(week.delivered, 'pct')} · read ${fmt(week.read, 'pct')} · failed ${fmt(week.failed, 'pct')}`}>
          <Funnel steps={deliveryFunnel(m?.delivery_7d)} ariaLabel="WhatsApp delivery funnel, 7 days" />
          <div className="subtle" style={{ fontSize: 12, marginTop: 8 }}>{fmt(m?.delivery_7d?.failed)} failed in 7 days</div>
        </Card>
        <Card title="Messages by type, today" sub="All outbound kinds">
          <HBarList items={Object.entries(m?.by_kind_today ?? {}).map(([k, v]) => ({ label: humanize(k), value: Number(v) || 0 })).sort((a, b) => b.value - a.value)} ariaLabel="Messages by type today" />
        </Card>
      </div>

      <div className="grid grid-21">
        <ChartCard title="Message traffic" sub="Outbound sent per day (WhatsApp + Telegram)" table={s.table([{ key: 'messages_sent', label: 'Sent' }, { key: 'messages_in', label: 'Received' }])}>
          <TimeSeriesChart days={s.days} series={[{ name: 'Sent', values: s.values('messages_sent') }]} kind="bar" highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Messages sent per day" />
        </ChartCard>
        <Card title="Webhook activity" sub="Last 24 hours by outcome">
          {hits.length ? <HBarList items={hits} ariaLabel="Webhook hits by outcome" /> : <div className="muted">No webhook hits in 24h.</div>}
          <dl className="def-list" style={{ marginTop: 14 }}>
            <dt>Last hit</dt><dd>{fmtDateTime(m?.webhook?.last_hit_at)} ({fmtAgo(m?.webhook?.last_hit_at)})</dd>
            <dt>Last status</dt><dd>{fmtDateTime(m?.webhook?.last_status_at)}</dd>
            <dt>Last inbound</dt><dd>{fmtDateTime(m?.webhook?.last_inbound_at)}</dd>
          </dl>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card title="Telegram" sub="Bot and Telegram Business">
          <Stats
            items={[
              { label: 'Linked accounts', value: m?.telegram_linked },
              { label: 'Business chats open (24h)', value: m?.conversations?.telegram_business_open_24h },
            ]}
          />
          <p className="subtle" style={{ fontSize: 12, margin: '10px 0 0' }}>Telegram sends are included in the channel and status breakdown. Telegram delivery receipts are not reported by the API.</p>
        </Card>
        <Card title="Today by channel and status" sub="Every outbound row today, including service replies">
          <HBarList items={byChannelStatus} ariaLabel="Outbound by channel and status" />
        </Card>
      </div>

      <DataGaps
        intro="Not available from the current API:"
        gaps={[
          { metric: 'AiSensy wallet balance', why: <>AiSensy publishes no balance API AltFit can call. Check the AiSensy dashboard.</> },
          { metric: 'Integration uptime %', why: <>Requires an external probe or a stored history of health checks.</> },
          { metric: 'Average reply time', why: <>Message-to-reply latency can be computed from <code>wa_outbound</code> and <code>wa_inbound</code>; not aggregated today. Per-message reply times are visible in the Message log.</> },
          { metric: 'API request volume', why: <><code>api_rate_events</code> exists in AltFit but is not exposed.</> },
        ]}
      />
    </>
  );
}

const STATUS_LABEL: Record<string, { text: string; tone: 'good' | 'warning' | 'unknown' }> = {
  mapped: { text: 'Shown', tone: 'good' },
  people: { text: 'Shown (people)', tone: 'good' },
  people_hidden: { text: 'Admins with a people key', tone: 'unknown' },
  club_wa_tracker: { text: 'Shown on Club invites', tone: 'good' },
  wa_ops: { text: 'Shown on WhatsApp desk', tone: 'good' },
  ops_part: { text: 'Shown on WhatsApp desk', tone: 'good' },
  wa_credits: { text: 'Shown on Club invites (credits)', tone: 'good' },
  new: { text: 'New, not shown yet', tone: 'warning' },
};

/** Every field the live API returned, so a new AltFit feed is visible the moment it ships. Names and sizes only. */
function ApiFeeds() {
  const { snap } = useDashboard();
  const inv = snap?.inventory;
  const label = (status: string) => STATUS_LABEL[status === 'people' && !snap?.peopleVisible ? 'people_hidden' : status];
  if (!inv) return null;
  const fresh = [...inv.envelope, ...inv.data].filter((f) => f.status === 'new');
  return (
    <Card
      title="API feeds"
      sub={fresh.length ? `${fresh.length} new field${fresh.length === 1 ? '' : 's'} in the live response` : `All ${inv.data.length} fields in the live response are mapped`}
      info="Read from the latest AltFit Dashboard API response. Only field names, types and sizes are listed. New fields are withheld from viewers until mapped, because a new feed may list individual members."
    >
      <div className="table-wrap">
      <table className="data">
        <thead>
          <tr><th>Field</th><th>Type</th><th className="num">Size</th><th>Dashboard</th></tr>
        </thead>
        <tbody>
          {[...inv.envelope.filter((f) => f.status === 'new').map((f) => ({ ...f, key: `(envelope) ${f.key}` })), ...inv.data]
            .sort((a, b) => (a.status === 'new' ? -1 : 0) - (b.status === 'new' ? -1 : 0))
            .map((f) => (
              <tr key={f.key}>
                <td><code>{f.key}</code></td>
                <td className="subtle">{f.type}</td>
                <td className="num subtle">{f.size === null ? '–' : `${fmt(f.size)} ${f.type === 'array' ? (f.size === 1 ? 'row' : 'rows') : f.size === 1 ? 'key' : 'keys'}`}</td>
                <td><StatusPill status={label(f.status).tone} label={f.status === 'new' && !snap?.peopleVisible ? 'New, admins only until mapped' : label(f.status).text} /></td>
              </tr>
            ))}
        </tbody>
      </table>
      </div>
    </Card>
  );
}
