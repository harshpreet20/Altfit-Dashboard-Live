import { describe, expect, it } from 'vitest';
import { fixture } from './fixture';
import {
  cancellationRateToday, countBy, delta, deliveryRates, depthFunnel, fillRate, hourly, integrationHealth, kpi, rangeDays, revenueStats, totalPeople, windowSum,
} from '@/lib/metrics';

describe('windowSum', () => {
  const d = fixture();
  it('today compares with yesterday', () => {
    // day 13 -> 14 registrations, day 12 -> 13
    expect(windowSum(d, 'registrations', 'today')).toEqual({ value: 14, previous: 13 });
  });
  it('7d sums the last 7 days and the 7 before', () => {
    // days 7..13 -> 8..14 = 77 ; days 0..6 -> 1..7 = 28
    expect(windowSum(d, 'registrations', '7d')).toEqual({ value: 77, previous: 28 });
  });
  it('14d has no comparison window', () => {
    expect(windowSum(d, 'registrations', '14d')).toEqual({ value: 105, previous: null });
  });
  it('30d is not computed from the series', () => {
    expect(windowSum(d, 'registrations', '30d')).toEqual({ value: null, previous: null });
  });
  it('handles a short series without a full previous window', () => {
    const short = fixture({ series_14d: fixture().series_14d.slice(0, 10) });
    expect(windowSum(short, 'new_people', '7d').previous).toBeNull();
  });
  it('rangeDays follows the range', () => {
    expect(rangeDays(d, 'today')).toHaveLength(1);
    expect(rangeDays(d, '7d')).toHaveLength(7);
    expect(rangeDays(d, '30d')).toHaveLength(0);
  });
});

describe('delta', () => {
  it('is relative change', () => expect(delta({ value: 77, previous: 28 })).toBeCloseTo(1.75));
  it('is null when previous is zero or missing', () => {
    expect(delta({ value: 5, previous: 0 })).toBeNull();
    expect(delta({ value: 5, previous: null })).toBeNull();
  });
});

describe('KPIs', () => {
  const d = fixture();
  it('revenue uses the series for 7d and the rolling total for 30d', () => {
    expect(kpi('revenue').compute(d, '7d').value).toBe(7700);
    expect(kpi('revenue').compute(d, '30d')).toMatchObject({ value: 20000, previous: null });
  });
  it('members total is point in time', () => {
    expect(kpi('members_total').compute(d, '7d')).toMatchObject({ value: 90, previous: null });
  });
  it('daily active rate divides by all accounts', () => {
    expect(totalPeople(d)).toBe(100);
    expect(kpi('daily_active_rate').compute(d, 'today').value).toBeCloseTo(0.1);
  });
  it('growth rate = new / base at period start', () => {
    // 7 new in last 7 days, base = 100 - 7 = 93 ; previous: 7 / (93 - 7)
    const g = kpi('growth_rate').compute(d, '7d');
    expect(g.value).toBeCloseTo(7 / 93);
    expect(g.previous).toBeCloseTo(7 / 86);
  });
  it('every KPI returns a basis for every range without throwing', () => {
    for (const r of ['today', '7d', '14d', '30d'] as const) {
      for (const id of ['members_total', 'active_today', 'new_signups', 'revenue', 'games_today', 'registrations', 'daily_active_rate', 'growth_rate']) {
        expect(kpi(id).compute(d, r).basis).toBeTruthy();
      }
    }
  });
  it('degrades instead of crashing on a partial payload', () => {
    const broken = { series_14d: [] } as unknown as ReturnType<typeof fixture>;
    expect(kpi('revenue').compute(broken, '7d').value).toBeNull();
    expect(kpi('members_total').compute(broken, '7d').value).toBe(0);
  });
});

describe('section derivations', () => {
  const d = fixture();
  it('revenue stats', () => {
    expect(revenueStats(d, '7d')).toMatchObject({ transactions: 20, amount: 5000, avgTicket: 250 });
    expect(revenueStats(d, '14d').transactions).toBeNull();
  });
  it('fill and cancellation', () => {
    expect(fillRate(d)).toBeCloseTo(0.75);
    expect(cancellationRateToday(d)).toBeCloseTo(0.1);
  });
  it('delivery rates are relative to sent', () => {
    expect(deliveryRates(d.messages.delivery_today)).toEqual({ delivered: 0.75, read: 0.4, failed: 0.2 });
  });
  it('integration health flags a stale webhook and high failures', () => {
    const now = new Date('2026-01-14T06:00:00Z').getTime();
    const ok = integrationHealth(d, now);
    expect(ok.find((c) => c.id === 'webhook')?.status).toBe('good');
    expect(ok.find((c) => c.id === 'whatsapp')?.status).toBe('warning'); // 20% failed
    const stale = integrationHealth(d, now + 8 * 3600_000);
    expect(stale.find((c) => c.id === 'webhook')?.status).toBe('critical');
  });
  it('depth funnel is cumulative and excludes failed', () => {
    const f = depthFunnel([{ depth: 'read' }, { depth: 'booked' }, { depth: 'sent' }, { depth: 'failed' }]);
    expect(f.stages.map((s) => s.value)).toEqual([3, 2, 2, 1, 1, 1]);
    expect(f.failed).toBe(1);
  });
  it('hourly buckets by IST hour', () => {
    // 04:00Z = 09:30 IST ; 18:45Z = 00:15 IST next day
    const h = hourly([{ at: '2026-01-14T04:00:00Z' }, { at: '2026-01-14T18:45:00Z' }], (r) => r.at);
    expect(h.values[9]).toBe(1);
    expect(h.values[0]).toBe(1);
  });
  it('countBy sorts by count then label', () => {
    expect(countBy(['b', 'a', 'b', null], (x) => x)).toEqual([
      { label: 'b', value: 2 },
      { label: 'Unknown', value: 1 },
      { label: 'a', value: 1 },
    ].sort((x, y) => y.value - x.value || x.label.localeCompare(y.label)));
  });
});

import { ticks } from '@/components/charts';
describe('axis ticks', () => {
  it('produces clean steps', () => {
    expect(ticks(24, 'int')).toEqual([0, 10, 20, 30]);
    expect(ticks(3, 'int')).toEqual([0, 1, 2, 3]);
    expect(ticks(1800, 'inr')).toEqual([0, 500, 1000, 1500, 2000]);
    expect(ticks(0, 'int')).toEqual([0, 1]);
  });
});
