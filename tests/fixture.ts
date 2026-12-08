import type { SnapshotData } from '@/lib/types';

// Synthetic snapshot with the exact shape of dashboard_snapshot(). Numbers are
// invented for tests only and chosen so expected values are easy to verify by hand.
export function fixture(overrides: Partial<SnapshotData> = {}): SnapshotData {
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    return d.toISOString().slice(0, 10);
  });
  return {
    generated_at: '2026-01-14T06:00:00Z',
    day_start: '2026-01-13T18:30:00Z',
    platform: {
      members_total: 90,
      people_by_role: { member: 90, admin: 2, community_admin: 3, vendor: 5 },
      new_today: 2,
      new_7d: 14,
      new_30d: 40,
      active_now: 1,
      active_today: 10,
      clubs_active: 4,
      memberships_active: 120,
    },
    games: { today: 4, today_capacity: 40, today_seats_taken: 30, live_now: 1, upcoming_7d: 12 },
    registrations: { today: 9, today_paid: 6, today_self_booked: 7, cancelled_today: 1, checked_in_today: 5, last_hour: 2, holds_open_now: 1, '7d': 70, '30d': 300 },
    revenue: { today: { count: 4, amount: 1000 }, '7d': { count: 20, amount: 5000 }, '30d': { count: 80, amount: 20000 } },
    messages: {
      settings: { send_mode: 'live', paused: false, daily_budget_rupees: 20 },
      spend_today: 10,
      today_by_channel_status: { 'whatsapp:sent': 20, 'whatsapp:failed': 2 },
      delivery_today: { sent: 20, delivered: 15, read: 8, failed: 4, held_for_budget: 0 },
      delivery_7d: { sent: 200, delivered: 150, read: 90, failed: 10 },
      by_kind_today: { club_update: 12, optin_ask: 8 },
      inbound_today: { messages: 6, people: 4, button_taps: 4, typed: 2 },
      conversations: { open_24h: 5, live_15m: 1, telegram_business_open_24h: 0 },
      optin: { on_whatsapp: 30, asked: 50, said_yes: 30, said_no: 5, with_phone: 95 },
      telegram_linked: 2,
      webhook: { last_hit_at: '2026-01-14T05:58:00Z', hits_24h: { ok: 100 }, last_inbound_at: '2026-01-14T05:00:00Z', last_status_at: '2026-01-14T05:58:00Z' },
      templates: { approved: 10, total: 10 },
    },
    outreach: {
      today: { reached: 5, clicked: 2, booked: 1, declined: 0, spend: 1, held_back: 2, simulated: 0 },
      '7d': { reached: 50, clicked: 10, booked: 8, declined: 1, spend: 8 },
      by_flow_7d: { fill: { reached: 30, booked: 6 }, comeback_7: { reached: 20, booked: 2 } },
      by_channel_7d: { push: 40, whatsapp: 10 },
    },
    // Day i (0-based): new_people = 1, registrations = i + 1, revenue = 100 * (i + 1)
    series_14d: days
      .map((day, i) => ({
        day,
        new_people: 1,
        registrations: i + 1,
        revenue: 100 * (i + 1),
        messages_sent: 10,
        messages_in: 5,
        reached: 2,
        booked_after_reach: 1,
      }))
      .reverse(), // API order is not relied on
    ...overrides,
  };
}
