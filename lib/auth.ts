import { createHash, timingSafeEqual } from 'node:crypto';
import type { Role } from './types';

// Dashboard access control. Credentials come from DASHBOARD_USERS
// ("user:password:role,user2:password2:role"). Role decides whether people-level
// tables are served (admin) or stripped server-side (viewer). The upstream key's
// own scope is a second, independent ceiling: a summary key never yields people
// data whatever the role.

interface UserEntry {
  user: string;
  passHash: Buffer;
  role: Role;
}

let cachedRaw: string | undefined;
let cachedUsers: UserEntry[] = [];

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest();

export function parseUsers(raw: string | undefined): UserEntry[] {
  if (!raw) return [];
  const out: UserEntry[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const first = trimmed.indexOf(':');
    const last = trimmed.lastIndexOf(':');
    if (first <= 0 || last === first) continue;
    const user = trimmed.slice(0, first);
    const pass = trimmed.slice(first + 1, last);
    const roleRaw = trimmed.slice(last + 1).toLowerCase();
    if (!pass) continue;
    const role: Role = roleRaw === 'admin' ? 'admin' : 'viewer';
    out.push({ user, passHash: sha(pass), role });
  }
  return out;
}

function users(): UserEntry[] {
  const raw = process.env.DASHBOARD_USERS;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedUsers = parseUsers(raw);
  }
  return cachedUsers;
}

export function authEnabled(): boolean {
  return users().length > 0;
}

export type AuthResult = { ok: true; role: Role; user: string | null } | { ok: false };

/** Resolve the caller's role from an Authorization header. Constant-time compare on hashed passwords. */
export function resolveRole(authorization: string | null, list: UserEntry[] = users()): AuthResult {
  if (list.length === 0) return { ok: true, role: 'viewer', user: null };
  if (!authorization || !authorization.toLowerCase().startsWith('basic ')) return { ok: false };
  let decoded: string;
  try {
    decoded = Buffer.from(authorization.slice(6).trim(), 'base64').toString('utf8');
  } catch {
    return { ok: false };
  }
  const sep = decoded.indexOf(':');
  if (sep <= 0) return { ok: false };
  const user = decoded.slice(0, sep);
  const passHash = sha(decoded.slice(sep + 1));
  let match: UserEntry | null = null;
  for (const entry of list) {
    // Compare every entry so timing does not reveal which user names exist.
    const passOk = timingSafeEqual(entry.passHash, passHash);
    const userOk = timingSafeEqual(sha(entry.user), sha(user));
    if (passOk && userOk && !match) match = entry;
  }
  return match ? { ok: true, role: match.role, user: match.user } : { ok: false };
}
