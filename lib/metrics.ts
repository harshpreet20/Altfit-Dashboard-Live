import type { RangeKey, SeriesDay, SnapshotData } from './types';
import type { Unit } from './format';

// Pure metric derivations. Every number on the dashboard comes through here so
// definitions live in one place and are unit-tested.
//
// Range model (driven by what the API can actually answer):
//   today -> IST calendar day from series_14d, compared with yesterday
//   7d    -> last 7 IST calendar days (incl. today) from series_14d, compared with the 7 before
//   14d   -> all of series_14d, no comparison (the API holds no earlier history)
//   30d   -> rolling 30x24h aggregates from the snapshot, no comparison, no daily breakdown
// Ranges beyond 30 days, month/year-to-date and custom ranges are not offered
// as live options because the API exposes no history to compute them from.

export const RANGES: { key: RangeKey; label: string; short: string }[] = [
  { key: 'today', label: 'Today', short: 'Today' },
  { key: '7d', label: 'Last 7 days', short: '7D' },
  { key: '14d', label: 'Last 14 days', short: '14D' },
  { key: '30d', label: 'Last 30 days', short: '30D' },
];

export const UNSUPPORTED_RANGES = [
  'Last 90 days',
  'This month',
  'This year',
  'Custom range',
];

export const RANGE_COMPARISON_LABEL: Record<RangeKey, string | null> = {
  today: 'vs yesterday',
  '7d': 'vs previous 7 days',
  '14d': null,
  '30d': null,
};

export function num(x: unknown): number {
  const n = typeof x === 'string' ? Number(x) : (x as number);
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

export function sortedSeries(data: SnapshotData): SeriesDay[] {
  return [...(data.series_14d ?? [])].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

export type SeriesKey = Exclude<keyof SeriesDay, 'day'>;

const RANGE_DAYS: Record<Exclude<RangeKey, '30d'>, number> = { today: 1, '7d': 7, '14d': 14 };

/** Days of series_14d that belong to the selected range (empty for 30d). */
export function rangeDays(data: SnapshotData, range: RangeKey): SeriesDay[] {
  if (range === '30d') return [];
  const s = sortedSeries(data);
  return s.slice(Math.max(0, s.length - RANGE_DAYS[range]));
}

export interface Windowed {
  value: number | null;
  previous: number | null;
}

/** Sum a series field over the range and over the equal-length window before it (when it fits in 14 days). */
export function windowSum(data: SnapshotData, key: SeriesKey, range: RangeKey): Windowed {
  if (range === '30d') return { value: null, previous: null };
  const s = sortedSeries(data);
  const n = RANGE_DAYS[range];
  if (s.length === 0) return { value: null, previous: null };
  const cur = s.slice(Math.max(0, s.length - n));
  const value = cur.reduce((acc, d) => acc + num(d[key]), 0);
  let previous: number | null = null;
  if (s.length >= 2 * n) {
    previous = s.slice(s.length - 2 * n, s.length - n).reduce((acc, d) => acc + num(d[key]), 0);
  }
  return { value, previous };
}

/** Relative change, or null when undefined (no previous period, or previous is zero). */
export function delta(w: Windowed): number | null {
  if (w.value === null || w.previous === null || w.previous === 0) return null;
  return (w.value - w.previous) / w.previous;
}

export function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a === null || a === undefined || b === null || b === undefined || !Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

export function totalPeople(data: SnapshotData): number {
  return Object.values(data.platform?.people_by_role ?? {}).reduce((a, n) => a + num(n), 0);
}

export function seriesOf(data: SnapshotData, key: SeriesKey): { day: string; value: number }[] {
  return sortedSeries(data).map((d) => ({ day: d.day, value: num(d[key]) }));
}

// ---------------------------------------------------------------------------
// KPI catalogue

export type Section =
  | 'overview'
  | 'membership'
  | 'revenue'
  | 'events'
  | 'engagement'
  | 'communities'
  | 'vendors'
  | 'automation'
  | 'integrations'
  | 'messages'
  | 'invites'
  | 'desk';

export interface KpiResult {
  value: number | null;
  previous: number | null;
  /** Shown under the value: what the number is measured over. */
  basis: string;
  /** Present when the value cannot be computed for this range. */
  unavailable?: string;
  /** Extra line, e.g. "3 live now". */
  context?: string;
}

export interface KpiDef {
  id: string;
  label: string;
  unit: Unit;
  /** Which direction is good, for delta colouring. */
  good: 'up' | 'down' | 'neutral';
  /** Tooltip definition. */
  definition: string;
  /** Upstream field(s) the number is read from. */
  source: string;
  /** Section the drill-down links to. */
  section: Section;
  /** Series used for the sparkline and drill-down chart. */
  spark?: { key: SeriesKey; label: string };
  /** Point-in-time metrics ignore the range. */
  live?: boolean;
  compute: (d: SnapshotData, r: RangeKey) => KpiResult;
}

const BASIS: Record<RangeKey, string> = {
  today: 'Today (IST)',
  '7d': 'Last 7 calendar days',
  '14d': 'Last 14 calendar days',
  '30d': 'Rolling 30 days',
};

function fromSeries(key: SeriesKey, rolling30?: (d: SnapshotData) => number | undefined) {
  return (d: SnapshotData, r: RangeKey): KpiResult => {
    if (r === '30d') {
      const v = rolling30?.(d);
      return v === undefined
        ? { value: null, previous: null, basis: BASIS[r], unavailable: 'The API has no 30-day total for this metric (daily history covers 14 days).' }
        : { value: v, previous: null, basis: BASIS[r] };
    }
    const w = windowSum(d, key, r);
    return { ...w, basis: BASIS[r] };
  };
}

export const KPIS: KpiDef[] = [
  {
    id: 'members_total',
    label: 'Total members',
    unit: 'int',
    good: 'up',
    live: true,
    section: 'membership',
    definition: 'Accounts with the member role right now. Excludes admins, club admins and vendors. The sparkline shows daily sign-ups across all roles.',
    source: 'platform.members_total',
    spark: { key: 'new_people', label: 'Daily sign-ups' },
    compute: (d) => ({
      value: num(d.platform?.members_total),
      previous: null,
      basis: 'Now',
      context: `${fmtInt(num(d.platform?.memberships_active))} active club memberships`,
    }),
  },
  {
    id: 'active_today',
    label: 'Active members',
    unit: 'int',
    good: 'up',
    live: true,
    section: 'engagement',
    definition: 'Accounts that opened AltFit since IST midnight (profiles.last_active_at). "Live" counts the last 5 minutes. Weekly and monthly actives are not exposed by the API.',
    source: 'platform.active_today, platform.active_now',
    compute: (d) => ({
      value: num(d.platform?.active_today),
      previous: null,
      basis: 'Today (IST)',
      context: `${fmtInt(num(d.platform?.active_now))} live in the last 5 min`,
    }),
  },
  {
    id: 'new_signups',
    label: 'New sign-ups',
    unit: 'int',
    good: 'up',
    section: 'membership',
    definition: 'New AltFit accounts created in the period, all roles.',
    source: 'series_14d[].new_people, platform.new_30d',
    spark: { key: 'new_people', label: 'Daily sign-ups' },
    compute: fromSeries('new_people', (d) => num(d.platform?.new_30d)),
  },
  {
    id: 'revenue',
    label: 'Revenue',
    unit: 'inr',
    good: 'up',
    section: 'revenue',
    definition: 'Paid game payments plus paid club dues (community_event_payments + community_ledger_payments, status = paid), gross, in rupees. Refunds and fees are not netted out.',
    source: 'series_14d[].revenue, revenue.30d.amount',
    spark: { key: 'revenue', label: 'Daily revenue' },
    compute: fromSeries('revenue', (d) => num(d.revenue?.['30d']?.amount)),
  },
  {
    id: 'games_today',
    label: 'Games today',
    unit: 'int',
    good: 'up',
    live: true,
    section: 'events',
    definition: 'Non-cancelled games scheduled for today (IST). Historical game counts are not exposed by the API.',
    source: 'games.today, games.upcoming_7d, games.live_now',
    compute: (d) => ({
      value: num(d.games?.today),
      previous: null,
      basis: 'Today (IST)',
      context: `${fmtInt(num(d.games?.upcoming_7d))} in the next 7 days · ${fmtInt(num(d.games?.live_now))} live`,
    }),
  },
  {
    id: 'registrations',
    label: 'Game registrations',
    unit: 'int',
    good: 'up',
    section: 'events',
    definition: 'Seats booked in games during the period, excluding registrations that are now cancelled.',
    source: 'series_14d[].registrations, registrations.30d',
    spark: { key: 'registrations', label: 'Daily registrations' },
    compute: fromSeries('registrations', (d) => num(d.registrations?.['30d'])),
  },
  {
    id: 'daily_active_rate',
    label: 'Daily active rate',
    unit: 'pct',
    good: 'up',
    live: true,
    section: 'engagement',
    definition: 'Accounts active today divided by all accounts (every role). A stickiness proxy; true DAU/MAU needs monthly actives, which the API does not expose.',
    source: 'platform.active_today / sum(platform.people_by_role)',
    compute: (d) => ({ value: ratio(num(d.platform?.active_today), totalPeople(d)), previous: null, basis: 'Today (IST)' }),
  },
  {
    id: 'growth_rate',
    label: 'Growth rate',
    unit: 'pct',
    good: 'up',
    section: 'membership',
    definition: 'New accounts in the period divided by accounts that existed at its start (all accounts now minus new ones). Assumes no deletions.',
    source: 'sign-ups in range / (sum(platform.people_by_role) - sign-ups in range)',
    spark: { key: 'new_people', label: 'Daily sign-ups' },
    compute: (d, r) => {
      const total = totalPeople(d);
      const s = fromSeries('new_people', (x) => num(x.platform?.new_30d))(d, r);
      if (s.value === null) return { ...s };
      const value = ratio(s.value, total - s.value);
      // Previous-period growth uses the base at the start of that earlier window.
      const previous = s.previous === null ? null : ratio(s.previous, total - s.value - s.previous);
      return { value, previous, basis: s.basis };
    },
  },
];

function fmtInt(n: number) {
  return new Intl.NumberFormat('en-IN').format(n);
}

export function kpi(id: string): KpiDef {
  const k = KPIS.find((x) => x.id === id);
  if (!k) throw new Error(`Unknown KPI ${id}`);
  return k;
}

// ---------------------------------------------------------------------------
// Section-level derivations

export function revenueStats(d: SnapshotData, r: RangeKey) {
  // Transaction counts only exist for today / rolling 7d / rolling 30d.
  const win = r === 'today' ? d.revenue?.today : r === '7d' ? d.revenue?.['7d'] : r === '30d' ? d.revenue?.['30d'] : undefined;
  const count = win ? num(win.count) : null;
  const amount = win ? num(win.amount) : null;
  return {
    transactions: count,
    amount,
    avgTicket: ratio(amount, count),
    basis: r === 'today' ? 'Today (IST)' : r === '7d' ? 'Rolling 7 days' : r === '30d' ? 'Rolling 30 days' : null,
  };
}

export function fillRate(d: SnapshotData): number | null {
  return ratio(num(d.games?.today_seats_taken), num(d.games?.today_capacity));
}

export function cancellationRateToday(d: SnapshotData): number | null {
  const kept = num(d.registrations?.today);
  const cancelled = num(d.registrations?.cancelled_today);
  return ratio(cancelled, kept + cancelled);
}

export function deliveryRates(c: { sent: number; delivered: number; read: number; failed: number } | undefined) {
  if (!c) return { delivered: null, read: null, failed: null };
  const sent = num(c.sent);
  return {
    delivered: ratio(num(c.delivered), sent),
    read: ratio(num(c.read), sent),
    // `failed` includes sends that never left (status failed) and sends AiSensy later
    // reported as failed, so it is expressed relative to `sent`, not as a share of attempts.
    failed: ratio(num(c.failed), sent),
  };
}

export function budgetUse(d: SnapshotData): number | null {
  return ratio(num(d.messages?.spend_today), num(d.messages?.settings?.daily_budget_rupees));
}

export type Health = 'good' | 'warning' | 'critical' | 'unknown';

export interface HealthCheck {
  id: string;
  label: string;
  status: Health;
  detail: string;
}

/** Integration health derived from webhook recency, failure share, send mode and budget. */
export function integrationHealth(d: SnapshotData, now = Date.now()): HealthCheck[] {
  const m = d.messages;
  const checks: HealthCheck[] = [];
  if (!m) return checks;

  const lastHit = m.webhook?.last_hit_at ? new Date(m.webhook.last_hit_at).getTime() : null;
  const hits = m.webhook?.hits_24h ?? {};
  const hitTotal = Object.values(hits).reduce((a, n) => a + num(n), 0);
  const hitBad = hitTotal - num(hits.ok);
  const ageMin = lastHit === null ? null : (now - lastHit) / 60000;
  checks.push({
    id: 'webhook',
    label: 'AiSensy webhook',
    status: ageMin === null ? 'critical' : ageMin > 360 ? 'critical' : ageMin > 60 || (hitTotal > 0 && hitBad / hitTotal > 0.05) ? 'warning' : 'good',
    detail:
      ageMin === null
        ? 'No webhook hit has ever been recorded.'
        : `Last hit ${Math.round(ageMin)} min ago · ${hitTotal} hits in 24h${hitBad ? `, ${hitBad} not ok` : ''}`,
  });

  const today = m.delivery_today;
  const attempted = num(today?.sent);
  const failShare = ratio(num(today?.failed), attempted);
  checks.push({
    id: 'whatsapp',
    label: 'WhatsApp delivery',
    status: m.settings?.paused ? 'warning' : attempted === 0 ? 'unknown' : failShare !== null && failShare > 0.25 ? 'critical' : failShare !== null && failShare > 0.1 ? 'warning' : 'good',
    detail: m.settings?.paused
      ? 'Sending is paused in AltFit settings.'
      : attempted === 0
        ? 'Nothing sent today yet.'
        : `${num(today?.failed)} failed of ${attempted} sent today`,
  });

  const use = budgetUse(d);
  checks.push({
    id: 'budget',
    label: 'Daily message budget',
    status: use === null ? 'unknown' : use >= 1 ? 'warning' : 'good',
    detail:
      use === null
        ? 'No daily budget configured.'
        : `₹${num(m.spend_today).toFixed(2)} of ₹${num(m.settings?.daily_budget_rupees)} used${num(m.delivery_today?.held_for_budget) ? ` · ${num(m.delivery_today?.held_for_budget)} held for budget` : ''}`,
  });

  checks.push({
    id: 'templates',
    label: 'WhatsApp templates',
    status: num(m.templates?.total) === 0 ? 'unknown' : num(m.templates?.approved) < num(m.templates?.total) ? 'warning' : 'good',
    detail: `${num(m.templates?.approved)} of ${num(m.templates?.total)} approved`,
  });

  checks.push({
    id: 'telegram',
    label: 'Telegram',
    status: num(m.telegram_linked) > 0 ? 'good' : 'unknown',
    detail: `${num(m.telegram_linked)} linked accounts · ${num(m.conversations?.telegram_business_open_24h)} business chats open (24h)`,
  });
  return checks;
}

/** Outreach funnel for a window: reached -> clicked -> booked. */
export function outreachFunnel(d: SnapshotData, which: 'today' | '7d') {
  const w = d.outreach?.[which];
  return [
    { id: 'reached', label: 'Reached', value: num(w?.reached) },
    { id: 'clicked', label: 'Clicked', value: num(w?.clicked) },
    { id: 'booked', label: 'Booked', value: num(w?.booked) },
  ];
}

export function deliveryFunnel(c: SnapshotData['messages']['delivery_today'] | undefined) {
  return [
    { id: 'sent', label: 'Sent', value: num(c?.sent) },
    { id: 'delivered', label: 'Delivered', value: num(c?.delivered) },
    { id: 'read', label: 'Read', value: num(c?.read) },
  ];
}

export function optinFunnel(d: SnapshotData) {
  const o = d.messages?.optin;
  return [
    { id: 'with_phone', label: 'Have a phone number', value: num(o?.with_phone) },
    { id: 'asked', label: 'Asked to opt in', value: num(o?.asked) },
    { id: 'said_yes', label: 'Said yes', value: num(o?.said_yes) },
  ];
}

/** Group rows by a key and count, highest first. */
export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined): { label: string; value: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r) || 'Unknown';
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function sumBy<T>(rows: T[], key: (r: T) => string | null | undefined, val: (r: T) => number): { label: string; value: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r) || 'Unknown';
    m.set(k, (m.get(k) ?? 0) + val(r));
  }
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export const DEPTH_ORDER = ['sent', 'delivered', 'read', 'replied', 'clicked', 'booked'] as const;

/** Cumulative depth funnel from messaged_today: a message at "read" also counts as sent and delivered. */
export function depthFunnel(rows: { depth: string }[]) {
  const counts = DEPTH_ORDER.map((stage, i) => ({
    id: stage,
    label: stage.charAt(0).toUpperCase() + stage.slice(1),
    value: rows.filter((r) => DEPTH_ORDER.indexOf(r.depth as (typeof DEPTH_ORDER)[number]) >= i).length,
  }));
  return { stages: counts, failed: rows.filter((r) => r.depth === 'failed').length };
}

const istHourFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });

/** IST hour (0-23) of an ISO timestamp. */
export function istHour(iso: string): number {
  return Number(istHourFmt.format(new Date(iso))) % 24;
}

/** Count rows per IST hour of day; keys are "00".."23". */
export function hourly<T>(rows: T[], at: (r: T) => string | null | undefined): { keys: string[]; values: number[] } {
  const values = new Array(24).fill(0) as number[];
  for (const r of rows) {
    const t = at(r);
    if (t) values[istHour(t)] += 1;
  }
  return { keys: values.map((_, h) => String(h).padStart(2, '0')), values };
}

export function hourLabel(key: string, style: 'short' | 'long' = 'short'): string {
  const h = Number(key);
  return style === 'long' ? `${key}:00 to ${String((h + 1) % 24).padStart(2, '0')}:00 IST` : `${key}:00`;
}
