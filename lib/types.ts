// Shape of GET https://www.altfit.org/api/dashboard/v1 -> `data`.
// Mirrors public.dashboard_snapshot(p_people) in the AltFit app. Every field is
// treated as optional at runtime (see lib/metrics.ts num()) so an additive or
// partial API change degrades a card to "unavailable" instead of crashing.

export type Scope = 'summary' | 'people';

export interface CountAmount {
  count: number;
  amount: number;
}

export interface SeriesDay {
  day: string; // YYYY-MM-DD, IST calendar day
  new_people: number;
  registrations: number;
  revenue: number;
  messages_sent: number;
  messages_in: number;
  reached: number;
  booked_after_reach: number;
}

export interface DeliveryCounts {
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  held_for_budget?: number;
}

export interface OutreachWindow {
  reached: number;
  clicked: number;
  booked: number;
  declined: number;
  spend: number;
  held_back?: number;
  simulated?: number;
}

export interface RegistrationRow {
  at: string;
  who: string | null;
  club: string | null;
  game: string | null;
  starts_at: string | null;
  status: string;
  payment: string;
  price: number | null;
  how: 'self' | 'added';
}

export type Depth = 'sent' | 'delivered' | 'read' | 'replied' | 'clicked' | 'booked' | 'failed' | string;

export interface MessagedRow {
  at: string;
  who: string | null;
  number: string | null;
  channel: string;
  kind: string | null;
  category: string | null;
  status: string;
  delivery: string;
  replied: boolean;
  replied_at: string | null;
  clicked: boolean;
  booked: boolean;
  depth: Depth;
}

export interface PushedRow {
  at: string;
  who: string | null;
  flow: string | null;
  depth: 'sent' | 'clicked' | 'declined' | 'booked' | string;
}

export interface FeedRow {
  at: string;
  direction: 'in' | 'out';
  channel: string;
  who: string | null;
  number: string | null;
  kind: string | null;
  text?: string | null;
  status?: string | null;
}

export interface SnapshotData {
  generated_at: string;
  day_start: string;
  platform: {
    members_total: number;
    people_by_role: Record<string, number>;
    new_today: number;
    new_7d: number;
    new_30d: number;
    active_now: number;
    active_today: number;
    clubs_active: number;
    memberships_active: number;
  };
  games: {
    today: number;
    today_capacity: number;
    today_seats_taken: number;
    live_now: number;
    upcoming_7d: number;
  };
  registrations: {
    today: number;
    today_paid: number;
    today_self_booked: number;
    cancelled_today: number;
    checked_in_today: number;
    last_hour: number;
    holds_open_now: number;
    '7d': number;
    '30d': number;
  };
  revenue: {
    today: CountAmount;
    '7d': CountAmount;
    '30d': CountAmount;
  };
  messages: {
    settings: { send_mode: string; paused: boolean; daily_budget_rupees: number } | null;
    spend_today: number;
    today_by_channel_status: Record<string, number>;
    delivery_today: DeliveryCounts;
    delivery_7d: DeliveryCounts;
    by_kind_today: Record<string, number>;
    inbound_today: { messages: number; people: number; button_taps: number; typed: number };
    conversations: { open_24h: number; live_15m: number; telegram_business_open_24h: number };
    optin: { on_whatsapp: number; asked: number; said_yes: number; said_no: number; with_phone: number };
    telegram_linked: number;
    webhook: {
      last_hit_at: string | null;
      hits_24h: Record<string, number>;
      last_inbound_at: string | null;
      last_status_at: string | null;
    };
    templates: { approved: number; total: number };
  };
  outreach: {
    today: OutreachWindow;
    '7d': OutreachWindow;
    by_flow_7d: Record<string, { reached: number; booked: number }>;
    by_channel_7d: Record<string, number>;
  };
  series_14d: SeriesDay[];
  // people scope only
  registrations_today?: RegistrationRow[];
  messaged_today?: MessagedRow[];
  pushed_today?: PushedRow[];
  conversation_feed?: FeedRow[];
}

export interface UpstreamEnvelope {
  /** Either field may signal people access: access.people === true or scope === 'people'. */
  scope?: Scope | string;
  access?: { people?: boolean; [k: string]: unknown };
  refresh_seconds: number;
  data: SnapshotData;
}

export type Role = 'admin' | 'viewer';

/** What our own /api/snapshot returns to the browser. */
export type SnapshotResponse =
  | {
      ok: true;
      role: Role;
      keyScope: Scope;
      peopleVisible: boolean;
      /** Why people-level data is hidden; null when visible. */
      peopleBlockedBy: 'key_scope' | 'role' | 'no_auth' | null;
      fetchedAt: string;
      upstreamLatencyMs: number;
      cached: boolean;
      /** True when the upstream failed and this is the last good snapshot. */
      stale: boolean;
      refreshSeconds: number;
      data: SnapshotData;
    }
  | {
      ok: false;
      code: 'not_configured' | 'unauthorized' | 'rate_limited' | 'upstream_unavailable' | 'bad_response' | 'network';
      message: string;
      retryAfterSeconds?: number;
    };

export type RangeKey = 'today' | '7d' | '14d' | '30d';
