import { describe, expect, it } from 'vitest';
import { columns, niceMax, periodStart } from '@/lib/usage';

const bucket = (key: string, cost: number) => ({ key, label: null, cost, calls: 1, tokens: 1 });

describe('usage periods', () => {
  const now = new Date(2026, 2, 10, 15);
  it('includes today in "last 7 days"', () => {
    expect(new Date(periodStart('7', now)!)).toEqual(new Date(2026, 2, 4));
    expect(new Date(periodStart('month', now)!)).toEqual(new Date(2026, 2, 1));
    expect(periodStart('all', now)).toBeUndefined();
  });
  it('fills empty days, and does not skip or repeat one when clocks change', () => {
    const days = columns([bucket('2026-10-26', 2)], new Date(2026, 9, 20).getTime(), new Date(2026, 9, 30, 9));
    expect(days.map((d) => d.key.slice(-2))).toEqual(['20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30']);
    expect(days.reduce((n, d) => n + d.cost, 0)).toBe(2);
  });
  it('switches to months for long ranges without losing cost', () => {
    const months = columns([bucket('2025-11-30', 1), bucket('2026-03-01', 2)], undefined, now);
    expect(months.map((m) => m.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
    expect(months.reduce((n, m) => n + m.cost, 0)).toBe(3);
  });
});

it('rounds the axis up to a readable maximum', () => {
  expect([0, 0.0003, 0.02, 0.7, 11].map((n) => +niceMax(n).toPrecision(1))).toEqual([1, 0.0005, 0.02, 1, 20]);
});
