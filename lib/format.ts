const intFmt = new Intl.NumberFormat('en-IN');
const compactFmt = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inr2Fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export type Unit = 'int' | 'inr' | 'inr2' | 'pct' | 'ms';

export function fmt(value: number | null | undefined, unit: Unit = 'int'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '–';
  switch (unit) {
    case 'inr':
      return inrFmt.format(value);
    case 'inr2':
      return inr2Fmt.format(value);
    case 'pct':
      return `${(value * 100).toFixed(value !== 0 && Math.abs(value) < 0.1 ? 1 : 0)}%`;
    case 'ms':
      return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${Math.round(value)}ms`;
    default:
      return Math.abs(value) >= 100_000 ? compactFmt.format(value) : intFmt.format(value);
  }
}

export function fmtAxis(value: number, unit: Unit = 'int'): string {
  if (unit === 'inr' || unit === 'inr2') return value >= 1000 ? `₹${compactFmt.format(value)}` : `₹${intFmt.format(value)}`;
  if (unit === 'pct') return `${Math.round(value * 100)}%`;
  return value >= 10_000 ? compactFmt.format(value) : intFmt.format(value);
}

export function fmtDelta(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return '–';
  const pct = delta * 100;
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${sign}${Math.abs(pct) >= 10 ? Math.abs(pct).toFixed(0) : Math.abs(pct).toFixed(1)}%`;
}

const IST = 'Asia/Kolkata';

export function fmtDay(isoDay: string, style: 'short' | 'long' = 'short'): string {
  // isoDay is an IST calendar day; anchor at noon UTC so no zone can shift it.
  const d = new Date(`${isoDay}T12:00:00Z`);
  return d.toLocaleDateString('en-IN', style === 'short' ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: IST });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: IST });
}

export function fmtAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function humanize(key: string): string {
  const s = key.replace(/[_:]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
