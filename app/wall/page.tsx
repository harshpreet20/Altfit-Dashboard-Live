'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDashboard } from '@/components/DashboardProvider';
import { FillHeight, Funnel, HBarList, Legend, SERIES, SegmentedBar, Sparkline, TimeSeriesChart } from '@/components/charts';
import { useSeries } from '@/components/hooks';
import { Delta, StatusPill } from '@/components/ui';
import {
  KPIS, RANGE_COMPARISON_LABEL, RANGES, cancellationRateToday, countBy, deliveryFunnel, deliveryRates, delta, depthFunnel, fillRate, integrationHealth,
  optinFunnel, outreachFunnel, rangeDays, ratio, revenueStats, seriesOf, totalPeople,
} from '@/lib/metrics';
import { fmt, fmtAgo, fmtTime, humanize } from '@/lib/format';

// Ultrawide wall: one screen, no scrolling, no interaction required.
// Layout wraps metrics around a central focus area:
//   top band    -> every headline KPI
//   left rail   -> members and engagement
//   centre      -> the trend charts
//   right rail  -> messaging and integration health
//   bottom band -> today's live activity (who was messaged / registered)

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <span className="tabular">
      {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Kolkata' })} IST ·{' '}
      {now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}
    </span>
  );
}

function Panel({ title, sub, children, grow, className = '' }: { title: string; sub?: string; children: React.ReactNode; grow?: boolean; className?: string }) {
  return (
    <section className={`wall-panel ${grow ? 'grow' : ''} ${className}`}>
      <header className="wall-panel-head">
        <h2>{title}</h2>
        {sub && <span>{sub}</span>}
      </header>
      <div className="wall-panel-body">{children}</div>
    </section>
  );
}

function Mini({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="wall-mini">
      <div className="wall-mini-label">{label}</div>
      <div className="wall-mini-value">{value}</div>
      {note && <div className="wall-mini-note">{note}</div>}
    </div>
  );
}

export default function WallPage() {
  const { data, snap, error, range, setRange, lastSuccessAt, loading } = useDashboard();
  const s = useSeries();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 10_000);
    return () => clearInterval(t);
  }, []);

  if (loading && !data) return <div className="wall wall-center">Loading live data…</div>;
  if (!data) {
    return (
      <div className="wall wall-center">
        <div>
          <div style={{ fontSize: '1.4em', fontWeight: 600 }}>No data</div>
          <div className="muted">{error?.message}</div>
          <Link href="/" className="btn" style={{ marginTop: 16 }}>Open dashboard</Link>
        </div>
      </div>
    );
  }

  const p = data.platform;
  const m = data.messages;
  const g = data.games;
  const r = data.registrations;
  const total = totalPeople(data);
  const health = integrationHealth(data);
  const rates = deliveryRates(m?.delivery_today);
  const rev = revenueStats(data, 'today');
  const people = snap?.peopleVisible;
  const msgs = data.messaged_today ?? [];
  const regs = data.registrations_today ?? [];
  const depth = depthFunnel(msgs);
  const cmp = RANGE_COMPARISON_LABEL[range];
  const inRange = rangeDays(data, range).length;
  const stale = snap?.stale || !!error;

  return (
    <div className="wall">
      <header className="wall-top">
        <div className="wall-brand">
          <span className="brand-mark">A</span>
          <div>
            <div style={{ fontWeight: 600 }}>AltFit Community Intelligence</div>
            <div className="subtle" style={{ fontSize: '0.8em' }}>Live wall</div>
          </div>
        </div>
        <div className="segmented wall-range" role="group" aria-label="Date range">
          {RANGES.map((x) => (
            <button key={x.key} type="button" aria-pressed={x.key === range} onClick={() => setRange(x.key)}>{x.short}</button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <span className="wall-status">
          <span className={`live-dot ${stale ? 'stale' : ''}`} /> {stale ? 'Stale' : 'Live'} · updated {fmtAgo(new Date(lastSuccessAt ?? Date.now()).toISOString())}
        </span>
        <span className="wall-clock"><Clock /></span>
        <Link href="/" className="btn btn-sm">Exit wall</Link>
      </header>

      {/* Top band: every headline KPI */}
      <div className="wall-kpis">
        {KPIS.map((k) => {
          const v = k.compute(data, range);
          const spark = k.spark ? seriesOf(data, k.spark.key).map((x) => x.value) : null;
          return (
            <div className="wall-kpi" key={k.id}>
              <div className="wall-kpi-label">{k.label}{k.live && <span className="live-dot" style={{ width: 6, height: 6, marginLeft: 6 }} />}</div>
              <div className="wall-kpi-row">
                <div className={`wall-kpi-value ${v.value === null ? 'na' : ''}`}>{v.value === null ? 'n/a' : fmt(v.value, k.unit)}</div>
                {spark && v.value !== null && <Sparkline values={spark} activeFrom={range === '30d' ? 0 : spark.length - inRange} width={84} height={30} label={k.spark!.label} />}
              </div>
              <div className="wall-kpi-foot">
                {delta(v) !== null ? <><Delta value={delta(v)} good={k.good} /> {cmp}</> : v.context ?? v.basis}
              </div>
            </div>
          );
        })}
      </div>

      <div className="wall-main">
        {/* Left rail */}
        <aside className="wall-rail">
          <Panel title="Members" sub={`${fmt(total)} accounts`}>
            <div className="wall-minis">
              <Mini label="Members" value={fmt(p?.members_total)} />
              <Mini label="Active today" value={fmt(p?.active_today)} note={`${fmt(p?.active_now)} live now`} />
              <Mini label="New (rolling 7d)" value={fmt(p?.new_7d)} note={`${fmt(p?.new_30d)} in rolling 30d`} />
              <Mini label="Clubs" value={fmt(p?.clubs_active)} note={`${fmt(p?.memberships_active)} memberships`} />
            </div>
            <div style={{ marginTop: '0.9em' }}>
              <SegmentedBar
                ariaLabel="Active today versus not"
                parts={[
                  { label: 'Active today', value: p?.active_today ?? 0, color: 'var(--s1)' },
                  { label: 'Not today', value: Math.max(0, total - (p?.active_today ?? 0)), color: 'var(--s-muted)', ink: 'var(--ink)' },
                ]}
              />
            </div>
          </Panel>
          <Panel title="Accounts by role">
            <HBarList limit={5} items={Object.entries(p?.people_by_role ?? {}).map(([k, v]) => ({ label: k === 'community_admin' ? 'Club admin' : humanize(k), value: Number(v) || 0 })).sort((a, b) => b.value - a.value)} ariaLabel="Accounts by role" />
          </Panel>
          <Panel title="WhatsApp opt-in" grow>
            <Funnel steps={optinFunnel(data)} ariaLabel="Opt-in funnel" />
          </Panel>
        </aside>

        {/* Centre focus */}
        <div className="wall-center-col">
          <div className="wall-today">
            <Mini label="Games today" value={fmt(g?.today)} note={`${fmt(g?.live_now)} live · ${fmt(g?.upcoming_7d)} next 7d`} />
            <Mini label="Seat fill" value={fmt(fillRate(data), 'pct')} note={`${fmt(g?.today_seats_taken)} / ${fmt(g?.today_capacity)}`} />
            <Mini label="Registered today" value={fmt(r?.today)} note={`${fmt(r?.last_hour)} last hour`} />
            <Mini label="Paid today" value={fmt(r?.today_paid)} note={`${fmt(r?.holds_open_now)} holds open`} />
            <Mini label="Checked in" value={fmt(r?.checked_in_today)} />
            <Mini label="Cancellations" value={fmt(r?.cancelled_today)} note={fmt(cancellationRateToday(data), 'pct')} />
            <Mini label="Revenue today" value={fmt(rev.amount, 'inr')} note={`${fmt(rev.transactions)} payments`} />
            <Mini label="Avg ticket today" value={fmt(rev.avgTicket, 'inr')} />
          </div>
          <Panel title="Game registrations" sub="Daily, last 14 days" grow>
            <FillHeight>
              {(h) => <TimeSeriesChart days={s.days} series={[{ name: 'Registrations', values: s.values('registrations') }]} kind="bar" height={h} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily registrations" />}
            </FillHeight>
          </Panel>
          <div className="wall-pair">
            <Panel title="Revenue" sub="Daily gross, ₹" grow>
              <FillHeight>
                {(h) => <TimeSeriesChart days={s.days} series={[{ name: 'Revenue', values: s.values('revenue') }]} unit="inr" height={h} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily revenue" />}
              </FillHeight>
            </Panel>
            <Panel title="Sign-ups" sub="Daily new accounts" grow>
              <FillHeight>
                {(h) => <TimeSeriesChart days={s.days} series={[{ name: 'Sign-ups', values: s.values('new_people') }]} kind="bar" height={h} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Daily sign-ups" />}
              </FillHeight>
            </Panel>
            <Panel title="Messages" sub="Sent vs received" grow>
              <Legend items={[{ name: 'Sent', color: SERIES[0] }, { name: 'Received', color: SERIES[1] }]} />
              <FillHeight>
                {(h) => <TimeSeriesChart days={s.days} series={[{ name: 'Sent', values: s.values('messages_sent') }, { name: 'Received', values: s.values('messages_in') }]} height={h} highlightFrom={s.highlightFrom} compareShift={s.compareShift} ariaLabel="Messages per day" />}
              </FillHeight>
            </Panel>
          </div>
        </div>

        {/* Right rail */}
        <aside className="wall-rail">
          <Panel title="Integration health">
            {health.map((h) => (
              <div className="wall-health" key={h.id}>
                <span>{h.label}</span>
                <StatusPill status={h.status} />
                <span className="wall-health-detail">{h.detail}</span>
              </div>
            ))}
          </Panel>
          <Panel title="WhatsApp today" sub={`${fmt(rates.delivered, 'pct')} delivered · ${fmt(rates.read, 'pct')} read`}>
            <Funnel steps={deliveryFunnel(m?.delivery_today)} ariaLabel="Delivery today" />
            <div className="wall-minis" style={{ marginTop: '0.8em' }}>
              <Mini label="Failed" value={fmt(m?.delivery_today?.failed)} />
              <Mini label="Spend" value={fmt(m?.spend_today, 'inr2')} note={`of ₹${fmt(m?.settings?.daily_budget_rupees)}`} />
              <Mini label="Replies" value={fmt(m?.inbound_today?.messages)} note={`${fmt(m?.inbound_today?.people)} people`} />
              <Mini label="Open chats" value={fmt(m?.conversations?.open_24h)} note={`${fmt(m?.conversations?.live_15m)} live`} />
            </div>
          </Panel>
          <Panel title="Outreach engine" sub={`7 days · ₹${fmt(data.outreach?.['7d']?.spend ?? 0)} spend`} grow>
            <Funnel steps={outreachFunnel(data, '7d')} ariaLabel="Outreach 7 days" />
            <div style={{ marginTop: '0.8em' }}>
              <HBarList limit={4} color="var(--s3)" items={Object.entries(data.outreach?.by_flow_7d ?? {}).map(([k, v]) => ({ label: humanize(k), value: Number(v.booked) || 0 })).sort((a, b) => b.value - a.value)} ariaLabel="Bookings by flow" />
            </div>
          </Panel>
        </aside>
      </div>

      {/* Bottom band: live activity */}
      <div className="wall-bottom">
        <Panel title="Who was messaged" sub={people ? `${msgs.length} today · ${depth.stages[5].value} booked` : 'Counts only'}>
          {people ? (
            <div className="wall-feed">
              {msgs.slice(0, 14).map((x, i) => (
                <div className="wall-feed-row" key={i}>
                  <span className="tabular subtle">{fmtTime(x.at)}</span>
                  <span className="wall-feed-who">{x.who ?? 'Unknown'} <span className="subtle tabular">{x.number ?? ''}</span></span>
                  <span className="subtle">{humanize(x.kind ?? '')}</span>
                  <span className={`wall-depth d-${x.depth}`}>{humanize(x.depth)}</span>
                </div>
              ))}
              {msgs.length === 0 && <div className="muted">Nothing sent yet today.</div>}
            </div>
          ) : (
            <div className="wall-minis">
              <Mini label="Sent" value={fmt(m?.delivery_today?.sent)} />
              <Mini label="Delivered" value={fmt(m?.delivery_today?.delivered)} />
              <Mini label="Read" value={fmt(m?.delivery_today?.read)} />
              <Mini label="Failed" value={fmt(m?.delivery_today?.failed)} />
            </div>
          )}
        </Panel>
        <Panel title="Registered today" sub={people ? `${regs.length} rows` : 'Counts only'}>
          {people ? (
            <div className="wall-feed">
              {regs.slice(0, 14).map((x, i) => (
                <div className="wall-feed-row" key={i}>
                  <span className="tabular subtle">{fmtTime(x.at)}</span>
                  <span className="wall-feed-who">{x.who ?? 'Unknown'}</span>
                  <span className="subtle" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.club} · {x.game}</span>
                  <span className={`wall-depth ${x.status === 'cancelled' ? 'd-failed' : x.payment === 'paid' ? 'd-booked' : 'd-sent'}`}>{x.status === 'cancelled' ? 'Cancelled' : humanize(x.payment)}</span>
                </div>
              ))}
              {regs.length === 0 && <div className="muted">No registrations yet today.</div>}
            </div>
          ) : (
            <div className="wall-minis">
              <Mini label="Today" value={fmt(r?.today)} />
              <Mini label="Self-booked" value={fmt(r?.today_self_booked)} />
              <Mini label="7 days" value={fmt(r?.['7d'])} />
              <Mini label="30 days" value={fmt(r?.['30d'])} />
            </div>
          )}
        </Panel>
        <Panel title="Today by club" sub={people ? 'Active registrations' : 'Admin only'}>
          {people ? (
            <HBarList limit={6} items={countBy(regs.filter((x) => x.status !== 'cancelled'), (x) => x.club)} ariaLabel="Registrations by club today" />
          ) : (
            <div className="muted">Per-club figures need a people-scope key and an admin login.</div>
          )}
        </Panel>
        <Panel title="Messages by type today">
          <HBarList limit={6} color="var(--s7)" items={Object.entries(m?.by_kind_today ?? {}).map(([k, v]) => ({ label: humanize(k), value: Number(v) || 0 })).sort((a, b) => b.value - a.value)} ariaLabel="Messages by type" />
          <div className="subtle" style={{ marginTop: '0.6em', fontSize: '0.85em' }}>Reply rate (14d): {fmt(ratio(s.values('messages_in').reduce((a, b) => a + b, 0), s.values('messages_sent').reduce((a, b) => a + b, 0)), 'pct')}</div>
        </Panel>
      </div>
    </div>
  );
}
