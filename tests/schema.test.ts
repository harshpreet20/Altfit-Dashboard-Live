import { describe, expect, it } from 'vitest';
import { asCredits, asOps, asTracker, inventory, shapeForCaller, TRACKER_KEY } from '@/lib/schema';
import type { SnapshotData } from '@/lib/types';
import { fixture } from './fixture';

const club = (name: string, withContacts = false) => ({
  community: name,
  limits: { whatsapp: 'approved', daily_invites: 50, daily_budget_rupees: 150, per_hour: 10, cold_per_hour: null, hours: '10 AM to 8 PM IST', paused_until: null, pause_reason: null },
  today: { invites_sent: 4, spend_rupees: 3.6, queued: 12, sending: 1 },
  eta_days: 1,
  health_7d: { sent: 40, delivered: 35, read: 20, failed: 3, meta_limited: 1, held_back: 2, opted_out: 0, spend: 36 },
  batches: [],
  ...(withContacts ? { contacts_batch: 'b1', contacts: [{ ord: 1, name: 'Asha K.', phone: '•••• 1234' }] } : {}),
});

const raw = (extra: Record<string, unknown>) => ({ ...fixture(), ...extra }) as unknown as SnapshotData;

describe('club tracker detection', () => {
  it('recognises the tracker by shape, not by name', () => {
    expect(asTracker([club('A'), club('B')])).toHaveLength(2);
    expect(asTracker(club('A'))).toHaveLength(1);
    expect(asTracker([{ community: 'A' }])).toBeNull();
    expect(asTracker([])).toBeNull();
  });

  it('normalises the tracker to club_wa_tracker under any upstream key', () => {
    const out = shapeForCaller(raw({ whatsapp_invites: [club('A')] }), true) as unknown as Record<string, unknown>;
    expect(out[TRACKER_KEY]).toHaveLength(1);
    expect(out.whatsapp_invites).toBeUndefined();
  });
});

describe('caller shaping', () => {
  it('withholds unrecognised fields from viewers but reports their names', () => {
    const r = raw({ members_feed: [{ who: 'Asha K.' }], messaged_today: [] });
    const viewer = shapeForCaller(r, false) as unknown as Record<string, unknown>;
    expect(viewer.members_feed).toBeUndefined();
    expect(viewer.messaged_today).toBeUndefined();
    expect(viewer.platform).toBeDefined();
    const inv = inventory(['scope', 'data', 'access', 'feeds_version'], r as unknown as Record<string, unknown>);
    expect(inv.data.find((f) => f.key === 'members_feed')).toMatchObject({ status: 'new', type: 'array', size: 1 });
    expect(inv.data.find((f) => f.key === 'messaged_today')?.status).toBe('people');
    expect(inv.envelope.find((f) => f.key === 'feeds_version')?.status).toBe('new');
  });

  it('passes unrecognised fields to people-visible admins', () => {
    const admin = shapeForCaller(raw({ members_feed: [] }), true) as unknown as Record<string, unknown>;
    expect(admin.members_feed).toEqual([]);
  });

  it('strips per-contact rows from the tracker for viewers', () => {
    const v = shapeForCaller(raw({ tracker: club('A', true) }), false);
    expect(v.club_wa_tracker?.[0].contacts).toBeUndefined();
    expect(v.club_wa_tracker?.[0].health_7d.sent).toBe(40);
    const a = shapeForCaller(raw({ tracker: club('A', true) }), true);
    expect(a.club_wa_tracker?.[0].contacts).toHaveLength(1);
  });

  it('labels the tracker field in the inventory', () => {
    const inv = inventory(['data'], raw({ wa: [club('A')] }) as unknown as Record<string, unknown>);
    expect(inv.trackerKey).toBe('wa');
    expect(inv.data.find((f) => f.key === 'wa')?.status).toBe('club_wa_tracker');
  });
});

const ops = () => ({
  generated_at: '2026-12-11T05:00:00Z',
  attention_by_club: [{ community_id: 'c1', club: 'Club One', people: 12, needs_attention: 3 }],
  callbacks: { open: 2, called: 1, closed: 4, last_7d: 5, rows: [{ at: 'x', name: 'Asha K.', phone: '1234', source: 'whatsapp', status: 'new', game: null, game_at: null, club: 'Club One', on_altfit: false }] },
  invite_queue: [],
  weekend_venue: [],
  browse_first_7d: { new_numbers: 30, sent_second_message: 18, opened_a_game: 12, tapped_book: 6, asked_for_call: 2, signed_up: 4 },
});
const credits = () => ({
  community_id: 'c1', community: 'Club One', access: 'approved', credits_on: true, balance: 42.5, granted: 500, spent_total: 457.5, spent_today: 12, spent_7d: 80,
  low_credit_at: 50, low: true, limits: { daily_cap: 60, admin_daily_budget: 150, owner_daily_limit: null, day_budget: 150, per_hour: 10, cold_per_hour: null, paused_until: null, pause_reason: null, owner_paused: false },
  ledger: [{ id: 'l1', delta: 500, kind: 'grant', note: null, created_at: 'x', by: 'Harsh P.' }], requests: [],
});

describe('WhatsApp desk and credits feeds', () => {
  it('recognises them by shape', () => {
    expect(asOps(ops())).not.toBeNull();
    expect(asOps({ callbacks: {} })).toBeNull();
    expect(asCredits([credits()])).toHaveLength(1);
    expect(asCredits({ balance: 1 })).toBeNull();
  });

  it('finds the desk under a key or spread at the top level of data', () => {
    const nested = shapeForCaller(raw({ wa_desk: ops() }), true);
    expect(nested.wa_ops?.callbacks?.open).toBe(2);
    expect((nested as unknown as Record<string, unknown>).wa_desk).toBeUndefined();
    const spread = shapeForCaller(raw(ops()), true);
    expect(spread.wa_ops?.browse_first_7d?.signed_up).toBe(4);
    expect((spread as unknown as Record<string, unknown>).callbacks).toBeUndefined();
    const inv = inventory(['data'], raw(ops()) as unknown as Record<string, unknown>);
    expect(inv.feeds.wa_ops).toBe('');
    expect(inv.data.find((f) => f.key === 'callbacks')?.status).toBe('ops_part');
  });

  it('removes names from both feeds for viewers', () => {
    const v = shapeForCaller(raw({ desk: ops(), club_credits: [credits()] }), false);
    expect(v.wa_ops?.callbacks?.rows).toBeUndefined();
    expect(v.wa_ops?.callbacks?.open).toBe(2);
    expect(v.wa_credits?.[0].ledger?.[0]).not.toHaveProperty('by');
    expect(v.wa_credits?.[0].balance).toBe(42.5);
    const a = shapeForCaller(raw({ desk: ops(), club_credits: [credits()] }), true);
    expect(a.wa_ops?.callbacks?.rows).toHaveLength(1);
    expect(a.wa_credits?.[0].ledger?.[0].by).toBe('Harsh P.');
  });
});
