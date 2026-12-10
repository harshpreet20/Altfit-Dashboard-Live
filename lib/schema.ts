import type { ClubTracker, SnapshotData, WaCredits, WaOps } from './types';
import { PEOPLE_FIELDS } from './permissions';

// Field inventory and new-feed handling for the AltFit Dashboard API.
//
// The API is additive: AltFit can add a feed at any time. This module
//  1. lists every field the live response carries and whether the dashboard maps it,
//  2. recognises newer AltFit feeds by their SHAPE, whatever key the API publishes them under:
//     - club invite tracker   public.dashboard_wa_tracker          -> data.club_wa_tracker
//     - WhatsApp operations   public.dashboard_wa_conversations    -> data.wa_ops
//     - club WhatsApp credits private.club_wa_credits_view         -> data.wa_credits
//  3. decides what a viewer may receive. Unrecognised fields are withheld from anyone
//     who cannot see people data, because a new feed may list individuals. Recognised
//     feeds reach viewers with their per-person rows removed.

export const KNOWN_ENVELOPE_KEYS = ['scope', 'access', 'refresh_seconds', 'data'] as const;

export const KNOWN_SUMMARY_KEYS = [
  'generated_at',
  'day_start',
  'platform',
  'games',
  'registrations',
  'revenue',
  'messages',
  'outreach',
  'series_14d',
] as const;

export const TRACKER_KEY = 'club_wa_tracker';
export const OPS_KEY = 'wa_ops';
export const CREDITS_KEY = 'wa_credits';

export type FeedId = typeof TRACKER_KEY | typeof OPS_KEY | typeof CREDITS_KEY;
export type FieldStatus = 'mapped' | 'people' | 'new' | FeedId | 'ops_part';

export const FEED_LABEL: Record<FeedId, string> = {
  club_wa_tracker: 'Club invites',
  wa_ops: 'WhatsApp desk',
  wa_credits: 'Club invites (credits)',
};

export interface FieldInfo {
  key: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  /** Array length, or key count for objects. Never values. */
  size: number | null;
  status: FieldStatus;
}

export interface Inventory {
  envelope: FieldInfo[];
  data: FieldInfo[];
  /** Upstream key each recognised feed was found under. */
  feeds: Partial<Record<FeedId, string>>;
  /** Kept for older clients. */
  trackerKey: string | null;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);

function typeOf(v: unknown): FieldInfo['type'] {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  const t = typeof v;
  return t === 'object' || t === 'string' || t === 'number' || t === 'boolean' ? t : 'string';
}
const sizeOf = (v: unknown) => (Array.isArray(v) ? v.length : isObj(v) ? Object.keys(v).length : null);

// ---------- recognisers ----------

const isTrackerItem = (x: unknown) => isObj(x) && Array.isArray(x.batches) && isObj(x.health_7d) && isObj(x.limits);
export function asTracker(v: unknown): ClubTracker[] | null {
  if (Array.isArray(v)) return v.length > 0 && v.every(isTrackerItem) ? (v as ClubTracker[]) : null;
  return isTrackerItem(v) ? [v as ClubTracker] : null;
}

const OPS_PARTS = ['attention_by_club', 'callbacks', 'invite_queue', 'weekend_venue', 'browse_first_7d', 'conversations'] as const;
/** dashboard_wa_conversations output: at least two of its sections in one object. */
export function asOps(v: unknown): WaOps | null {
  if (!isObj(v)) return null;
  const hits = OPS_PARTS.filter((k) => k in v).length;
  return hits >= 2 && (isObj(v.callbacks) || Array.isArray(v.invite_queue) || Array.isArray(v.weekend_venue)) ? (v as WaOps) : null;
}

const isCreditsItem = (x: unknown) => isObj(x) && 'balance' in x && 'credits_on' in x && isObj(x.limits);
export function asCredits(v: unknown): WaCredits[] | null {
  if (Array.isArray(v)) return v.length > 0 && v.every(isCreditsItem) ? (v as WaCredits[]) : null;
  return isCreditsItem(v) ? [v as WaCredits] : null;
}

const known = new Set<string>([...KNOWN_SUMMARY_KEYS, ...PEOPLE_FIELDS]);

/** Where each recognised feed lives upstream. '' for wa_ops means its sections sit at the top level of data. */
export function findFeeds(data: Obj): Partial<Record<FeedId, string>> {
  const out: Partial<Record<FeedId, string>> = {};
  for (const [k, v] of Object.entries(data)) {
    if (known.has(k)) continue;
    if (!out.club_wa_tracker && asTracker(v)) out.club_wa_tracker = k;
    else if (!out.wa_ops && asOps(v)) out.wa_ops = k;
    else if (!out.wa_credits && asCredits(v)) out.wa_credits = k;
  }
  if (!out.wa_ops && asOps(data)) out.wa_ops = '';
  return out;
}

/** Back-compat helper used by tests. */
export const findTracker = (data: Obj) => findFeeds(data).club_wa_tracker ?? null;

export function inventory(envelopeKeys: string[], data: Obj): Inventory {
  const feeds = findFeeds(data);
  const byKey = new Map<string, FeedId>(Object.entries(feeds).filter(([, k]) => k).map(([id, k]) => [k as string, id as FeedId]));
  const people = new Set<string>(PEOPLE_FIELDS);
  const summary = new Set<string>(KNOWN_SUMMARY_KEYS);
  const opsTop = feeds.wa_ops === '';
  const dataFields: FieldInfo[] = Object.entries(data).map(([key, v]) => ({
    key,
    type: typeOf(v),
    size: sizeOf(v),
    status: summary.has(key) ? 'mapped' : people.has(key) ? 'people' : byKey.get(key) ?? (opsTop && (OPS_PARTS as readonly string[]).includes(key) ? 'ops_part' : 'new'),
  }));
  const envSet = new Set<string>(KNOWN_ENVELOPE_KEYS);
  const envelope: FieldInfo[] = envelopeKeys.map((key) => ({ key, type: 'object', size: null, status: envSet.has(key) ? 'mapped' : 'new' }));
  return { envelope, data: dataFields, feeds, trackerKey: feeds.club_wa_tracker ?? null };
}

// ---------- viewer-safe copies of recognised feeds ----------

function opsForViewer(o: WaOps): WaOps {
  const copy: WaOps = { ...o };
  if (copy.callbacks) copy.callbacks = { ...copy.callbacks, rows: undefined };
  if (copy.conversations) copy.conversations = { ...copy.conversations, inbox: undefined };
  delete (copy as Obj).thread;
  return copy;
}

function creditsForViewer(c: WaCredits): WaCredits {
  // Ledger and top-up requests name the admin who made them.
  return { ...c, ledger: (c.ledger ?? []).map(({ by: _b, ...r }) => r), requests: (c.requests ?? []).map(({ by: _b, ...r }) => r) };
}

/**
 * Shape the data a caller receives.
 * - People visible (admin + people key): everything passes; recognised feeds are also copied to their normalised keys.
 * - Otherwise: known summary fields plus recognised feeds with per-person rows removed. Unrecognised fields are dropped;
 *   their names still appear in the inventory.
 */
export function shapeForCaller(raw: SnapshotData, peopleVisible: boolean): SnapshotData {
  const src = raw as unknown as Obj;
  const feeds = findFeeds(src);
  const out: Obj = {};
  if (peopleVisible) Object.assign(out, src);
  else for (const k of KNOWN_SUMMARY_KEYS) if (k in src) out[k] = src[k];

  const take = (id: FeedId) => {
    const k = feeds[id];
    if (k === undefined) return undefined;
    const v = k === '' ? src : src[k];
    if (k && k !== id && peopleVisible) delete out[k];
    return v;
  };

  const tracker = asTracker(take(TRACKER_KEY));
  if (tracker) out[TRACKER_KEY] = peopleVisible ? tracker : tracker.map(({ contacts: _c, contacts_batch: _b, ...rest }) => rest);

  const opsRaw = take(OPS_KEY);
  const ops = opsRaw ? (Object.fromEntries(OPS_PARTS.filter((p) => p in (opsRaw as Obj)).map((p) => [p, (opsRaw as Obj)[p]]).concat([['generated_at', (opsRaw as Obj).generated_at]])) as WaOps) : null;
  if (ops) {
    out[OPS_KEY] = peopleVisible ? ops : opsForViewer(ops);
    if (feeds.wa_ops === '' && peopleVisible) for (const p of OPS_PARTS) delete out[p];
  }

  const credits = asCredits(take(CREDITS_KEY));
  if (credits) out[CREDITS_KEY] = peopleVisible ? credits : credits.map(creditsForViewer);

  return out as unknown as SnapshotData;
}
