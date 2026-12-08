'use client';

import Link from 'next/link';
import { useDashboard } from '@/components/DashboardProvider';
import { KpiGrid } from '@/components/Kpi';
import { ChartCard, Funnel, Legend, SERIES, SegmentedBar, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { Card, Empty, PeopleLocked, StatusPill, Stats } from '@/components/ui';
import { ConversationFeed } from '@/components/ConversationFeed';
import { AnimatedNumber } from '@/components/DayPanel';
import type { SnapshotData } from '@/lib/types';
import { deliveryFunnel, deliveryRates, depthFunnel, fillRate, integrationHealth, outreachFunnel, RANGES } from '@/lib/metrics';
import { fmt, fmtTime, humanize } from '@/lib/format';

export default function OverviewPage() {
  const { data, range, snap } = useDashboard();
  const s = useSeries();
  if (!data) return null;
  const rangeLabel = RANGES.find((r) => r.key === range)!.label.toLowerCase();
  const health = integrationHealth(data);
  const rates = deliveryRates(data.messages?.delivery_today);
  const fr = fillRate(data);

  return (
    <>
      <LiveToday data={data} peopleVisible={!!snap?.peopleVisible} keyScope={snap?.keyScope} />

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

/** Live "today" band: the four headline counters, the message depth funnel, live registrations and the conversation feed. */
function LiveToday({ data, peopleVisible, keyScope }: { data: SnapshotData; peopleVisible: boolean; keyScope?: string }) {
  const r = data.registrations;
  const d = data.messages?.delivery_today;
  const c = data.messages?.conversations;
  const rates = deliveryRates(d);
  const messaged = data.messaged_today ?? [];
  const depth = depthFunnel(messaged);
  // The brief's funnel: sent > delivered > read > replied > booked (clicked is shown on the Message log).
  const steps = depth.stages.filter((x) => x.id !== 'clicked');
  const regs = [...(data.registrations_today ?? [])].sort((a, b) => (a.at < b.at ? 1 : -1));
  const locked = !peopleVisible;
  const lockNote = keyScope === 'summary' ? 'The server key has the summary scope.' : undefined;

  return (
    <section className="grid" style={{ gap: 10 }} aria-labelledby="live-head">
      <div className="section-head">
        <h2 id="live-head">Live today</h2>
        <p>IST day so far. Updates every refresh, independent of the date filter.</p>
      </div>
      <div className="grid grid-kpi">
        <LiveTile label="Registrations today" value={r?.today} foot={`${fmt(r?.today_paid)} paid · ${fmt(r?.today_self_booked)} self-booked · ${fmt(r?.last_hour)} in last hour`} href="/events" />
        <LiveTile label="Revenue today" value={data.revenue?.today?.amount} unit="inr" foot={`${fmt(data.revenue?.today?.count)} payments`} href="/revenue" />
        <div className="kpi live-tile">
          <span className="kpi-label">Messages today</span>
          <span className="msg-trio">
            <span><AnimatedNumber className="kpi-value" value={d?.sent ?? 0} /><small>sent</small></span>
            <span><AnimatedNumber className="kpi-value" value={d?.delivered ?? 0} /><small>delivered</small></span>
            <span><AnimatedNumber className="kpi-value" value={d?.read ?? 0} /><small>read</small></span>
          </span>
          <span className="kpi-foot">
            Of sent: {fmt(rates.delivered, 'pct')} delivered, {fmt(rates.read, 'pct')} read
            {(d?.failed ?? 0) > 0 && <b className="warn-ink"> · {fmt(d?.failed)} failed</b>}
            {(d?.held_for_budget ?? 0) > 0 && <span> · {fmt(d?.held_for_budget)} held for budget</span>}
          </span>
        </div>
        <LiveTile label="Open conversations" value={c?.open_24h} foot={`${fmt(c?.live_15m)} live in last 15 min · ${fmt(c?.telegram_business_open_24h)} Telegram`} href="/engagement" info="WhatsApp sessions with an inbound message in the last 24 hours (the free-reply window)." />
      </div>

      <div className="grid grid-3 live-grid">
        <Card title="Message funnel" sub={locked ? 'Delivery today (aggregate)' : `Furthest stage reached, ${fmt(messaged.length)} messages today`} actions={<Link className="btn btn-ghost btn-sm" href="/messages">Log →</Link>}>
          {locked ? (
            <>
              <Funnel steps={deliveryFunnel(data.messages?.delivery_today)} ariaLabel="Messages sent, delivered and read today" />
              <p className="subtle small-note">Replied and booked stages come from per-message rows, which need people-level access.</p>
            </>
          ) : messaged.length === 0 ? (
            <Empty title="No messages sent yet today" />
          ) : (
            <>
              <Funnel steps={steps} ariaLabel="Message depth funnel today" />
              {depth.failed > 0 && <p className="subtle small-note"><b className="warn-ink">{fmt(depth.failed)} failed</b> and are excluded from the funnel.</p>}
            </>
          )}
        </Card>

        <Card title="Live registrations" sub={locked ? 'Today' : `${fmt(regs.length)} today, newest first`} actions={<Link className="btn btn-ghost btn-sm" href="/events">All →</Link>}>
          {locked ? (
            <PeopleLocked what="The registrations list" />
          ) : regs.length === 0 ? (
            <Empty title="No registrations yet today" />
          ) : (
            <ul className="live-list" aria-live="polite">
              {regs.slice(0, 10).map((x, i) => (
                <li key={`${x.at}-${i}`}>
                  <span className="tabular subtle">{fmtTime(x.at)}</span>
                  <span className="live-main">
                    <b>{x.who ?? 'Unknown'}</b>
                    <span className="subtle">{x.game ?? 'Game'}{x.club ? ` · ${x.club}` : ''}{x.starts_at ? ` · starts ${fmtTime(x.starts_at)}` : ''}</span>
                  </span>
                  <span className="live-meta">
                    <span className={`tag tag-${x.payment === 'paid' ? 'good' : 'muted'}`}>{humanize(x.payment)}</span>
                    <span className="subtle">{x.how === 'self' ? 'self' : 'added'}{x.price ? ` · ${fmt(x.price, 'inr')}` : ''}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {locked ? (
          <Card title="Conversation feed" sub="Latest messages">
            <PeopleLocked what="The conversation feed" />
          </Card>
        ) : (
          <ConversationFeed rows={data.conversation_feed ?? []} limit={14} maxHeight={380} compact />
        )}
      </div>
      {locked && lockNote && <p className="subtle small-note">{lockNote}</p>}
    </section>
  );
}

function LiveTile({ label, value, unit = 'int', foot, href, info }: { label: string; value: number | undefined; unit?: 'int' | 'inr'; foot: string; href: string; info?: string }) {
  return (
    <Link className="kpi live-tile" href={href} title={info}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value-row">
        {value === undefined || value === null ? <span className="kpi-value na">Not reported</span> : <AnimatedNumber className="kpi-value" value={value} unit={unit} />}
      </span>
      <span className="kpi-foot">{foot}</span>
    </Link>
  );
}
