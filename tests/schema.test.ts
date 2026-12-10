import { describe, expect, it } from 'vitest';
import { asTracker, inventory, shapeForCaller, TRACKER_KEY } from '@/lib/schema';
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
    expect(inv.data.find((f) => f.key === 'wa')?.status).toBe('club_tracker');
  });
});
