import type { ClubTracker, SnapshotData } from './types';
import { PEOPLE_FIELDS } from './permissions';

// Field inventory and new-feed handling for the AltFit Dashboard API.
//
// The API is additive: AltFit can add a feed at any time. This module
//  1. lists every field the live response carries and whether the dashboard maps it,
//  2. recognises the club WhatsApp invite tracker (public.dashboard_wa_tracker) by shape,
//     whatever key the API publishes it under, and
//  3. decides what a viewer may receive. Unrecognised fields are withheld from anyone
//     who cannot see people data, because a new feed may list individuals.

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

/** Our normalised home for the club tracker, whatever the upstream key is. */
export const TRACKER_KEY = 'club_wa_tracker';

export type FieldStatus = 'mapped' | 'people' | 'club_tracker' | 'new';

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
  /** Upstream key the club tracker was found under, if any. */
  trackerKey: string | null;
}

function typeOf(v: unknown): FieldInfo['type'] {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  const t = typeof v;
  return t === 'object' || t === 'string' || t === 'number' || t === 'boolean' ? t : 'string';
}

function sizeOf(v: unknown): number | null {
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === 'object') return Object.keys(v).length;
  return null;
}

function isTrackerItem(x: unknown): boolean {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  return Array.isArray(o.batches) && !!o.health_7d && typeof o.health_7d === 'object' && !!o.limits;
}

/** The tracker is either an array of per-club objects (all clubs) or one club object. */
export function asTracker(v: unknown): ClubTracker[] | null {
  if (Array.isArray(v)) return v.length > 0 && v.every(isTrackerItem) ? (v as ClubTracker[]) : null;
  return isTrackerItem(v) ? [v as ClubTracker] : null;
}

export function findTracker(data: Record<string, unknown>): string | null {
  const known = new Set<string>([...KNOWN_SUMMARY_KEYS, ...PEOPLE_FIELDS]);
  for (const [k, v] of Object.entries(data)) {
    if (known.has(k)) continue;
    if (asTracker(v)) return k;
  }
  return null;
}

export function inventory(envelopeKeys: string[], data: Record<string, unknown>): Inventory {
  const trackerKey = findTracker(data);
  const people = new Set<string>(PEOPLE_FIELDS);
  const summary = new Set<string>(KNOWN_SUMMARY_KEYS);
  const dataFields: FieldInfo[] = Object.entries(data)
    .filter(([k]) => k !== TRACKER_KEY || trackerKey === TRACKER_KEY)
    .map(([key, v]) => ({
      key,
      type: typeOf(v),
      size: sizeOf(v),
      status: summary.has(key) ? 'mapped' : people.has(key) ? 'people' : key === trackerKey ? 'club_tracker' : 'new',
    }));
  const envSet = new Set<string>(KNOWN_ENVELOPE_KEYS);
  const envelope: FieldInfo[] = envelopeKeys.map((key) => ({ key, type: 'object', size: null, status: envSet.has(key) ? 'mapped' : 'new' }));
  return { envelope, data: dataFields, trackerKey };
}

/**
 * Shape the data a caller receives.
 * - People visible (admin + people key): everything passes, and the tracker is normalised to `club_wa_tracker`.
 * - Otherwise: only known summary fields, plus the tracker with any per-contact rows removed.
 *   Unrecognised fields are dropped; their names still appear in the inventory.
 */
export function shapeForCaller(raw: SnapshotData, peopleVisible: boolean): SnapshotData {
  const src = raw as unknown as Record<string, unknown>;
  const trackerKey = findTracker(src);
  const tracker = trackerKey ? asTracker(src[trackerKey]) : null;
  let out: Record<string, unknown>;
  if (peopleVisible) {
    out = { ...src };
  } else {
    out = {};
    for (const k of KNOWN_SUMMARY_KEYS) if (k in src) out[k] = src[k];
  }
  if (tracker) {
    out[TRACKER_KEY] = peopleVisible ? tracker : tracker.map(({ contacts: _c, contacts_batch: _b, ...rest }) => rest);
    if (trackerKey && trackerKey !== TRACKER_KEY) delete out[trackerKey];
  }
  return out as unknown as SnapshotData;
}
