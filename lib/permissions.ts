import type { SnapshotData } from './types';

export const PEOPLE_FIELDS = ['registrations_today', 'messaged_today', 'pushed_today', 'conversation_feed'] as const;

/** Remove every people-level field. Applied server-side for viewers and summary keys. */
export function stripPeople(data: SnapshotData): SnapshotData {
  const copy: SnapshotData = { ...data };
  for (const f of PEOPLE_FIELDS) delete copy[f];
  return copy;
}
