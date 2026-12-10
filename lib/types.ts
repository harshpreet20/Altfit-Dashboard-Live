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

/** One club's WhatsApp invite tracker: public.dashboard_wa_tracker / private.club_wa_tracker. */
export interface ClubTrackerBatch {
  id: string;
  source: string | null;
  file_name: string | null;
  approval: string | null;
  created_at: string;
  game: string | null;
  game_at: string | null;
  total: number;
  waiting: number;
  sending: number;
  whatsapp_sent: number;
  app_push: number;
  delivered: number;
  read: number;
  failed: number;
  not_sent: number;
  replied: number;
  signed_up: number;
  booked: number;
}

export interface ClubTrackerContact {
  ord: number;
  name: string;
  phone: string;
  kind: 'member' | 'contact' | string;
  queue_status: string;
  note: string | null;
  sent_at: string | null;
  delivery_status: string | null;
  problem: string | null;
  replied: boolean;
  signed_up: boolean;
  booked: boolean;
  quiet?: unknown;
}

export interface ClubTracker {
  community?: string;
  community_id?: string;
  generated_at?: string;
  limits: {
    whatsapp: string;
    daily_invites: number;
    daily_budget_rupees: number;
    per_hour: number;
    cold_per_hour: number | null;
    hours: string;
    paused_until: string | null;
    pause_reason: string | null;
  };
  platform?: { send_mode: string; marketing_paused_until: string | null; pause_reason: string | null } | null;
  today?: { invites_sent: number; spend_rupees: number; queued: number; sending: number };
  eta_days?: number | null;
  health_7d: { sent: number; delivered: number; read: number; failed: number; meta_limited: number; held_back: number; opted_out: number; spend: number };
  batches: ClubTrackerBatch[];
  contacts_batch?: string | null;
  contacts?: ClubTrackerContact[] | null;
}

/** public.dashboard_wa_conversations (all-clubs mode unless a club is requested). */
export interface WaCallbackRow {
  at: string;
  name: string | null;
  phone: string | null; // last 4 digits
  source: string | null;
  status: 'new' | 'called' | 'closed' | string;
  game: string | null;
  game_at: string | null;
  club: string | null;
  on_altfit: boolean;
}

export interface WaQueueBatch {
  batch_id: string;
  community_id: string;
  club: string;
  source: string | null;
  file_name: string | null;
  priority: number;
  approval: string | null;
  created_at: string;
  total: number | null;
  waiting_now: number;
  held_for_later: number;
  next_send_after: string | null;
  whatsapp_sent: number;
  app_push: number;
  sent_today: number;
  declined: number;
  booked: number;
}

export interface WaVenueSlot {
  booking_id: string;
  title: string | null;
  at: string;
  club: string | null;
  community_id: string | null;
  location: string | null;
  courts: unknown;
  levels: unknown;
  capacity: number | null;
  taken: number | null;
  spots_left: number | null;
  price: number | null;
  is_free: boolean | null;
}

export interface WaOps {
  generated_at?: string;
  attention_by_club?: { community_id: string; club: string; people: number; needs_attention: number }[];
  conversations?: { days: number; people: number; messages: number; needs_attention: number; by_flag: Record<string, number>; inbox?: unknown[] | null };
  callbacks?: { open: number; called: number; closed: number; last_7d: number; rows?: WaCallbackRow[] | null };
  invite_queue?: WaQueueBatch[];
  weekend_venue?: WaVenueSlot[];
  browse_first_7d?: { new_numbers: number; sent_second_message: number; opened_a_game: number; tapped_book: number; asked_for_call: number; signed_up: number } | null;
}

/** private.club_wa_credits_view, one per club. */
export interface WaCredits {
  community_id: string;
  community: string | null;
  access: string;
  credits_on: boolean;
  balance: number;
  granted: number;
  spent_total: number;
  spent_today: number;
  spent_7d: number;
  low_credit_at: number;
  low: boolean;
  limits: { daily_cap: number; admin_daily_budget: number; owner_daily_limit: number | null; day_budget: number; per_hour: number; cold_per_hour: number | null; paused_until: string | null; pause_reason: string | null; owner_paused: boolean };
  cost_each?: { marketing: number | null; utility: number | null };
  usage_30d?: { kind: string | null; sent: number; spend: number }[];
  daily_14d?: { day: string; sent: number; spend: number }[];
  held_back_7d?: number;
  ledger?: { id: string; delta: number; kind: string | null; note: string | null; created_at: string; by?: string | null }[];
  requests?: { id: string; amount: number; note: string | null; status: string; created_at: string; decided_at: string | null; decision_note: string | null; approved_amount: number | null; by?: string | null }[];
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
  /** Normalised by lib/schema from whichever key the API uses for dashboard_wa_tracker. */
  club_wa_tracker?: ClubTracker[];
  /** Normalised from dashboard_wa_conversations. */
  wa_ops?: WaOps;
  /** Normalised from club_wa_credits_view. */
  wa_credits?: WaCredits[];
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
      /** Every field the live API returned (names, types and sizes only), and whether it is mapped. */
      inventory: import('./schema').Inventory;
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
