import { ReportBucket, ReportFilter } from '../../../core/api/rbac.models';

export type Interval = 'day' | 'week' | 'month';

/** More daily columns than this are too thin to read. */
export const MAX_DAILY = 92;

const DAY = 86_400_000;

/** Today in India, where the call logs' days start and end. */
export function indiaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** Days in the period, both ends included; 0 when it is not a valid period. */
export function daysIn(from: string, to: string): number {
  const n = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY + 1;
  return n > 0 ? n : 0;
}

export function periodError(from: string, to: string): string {
  const n = daysIn(from, to);
  return !n ? 'The from date must be before the to date' : n > 366 ? 'Choose at most 366 days' : '';
}

export function fitInterval(interval: Interval, from: string, to: string): Interval {
  return interval === 'day' && daysIn(from, to) > MAX_DAILY ? 'week' : interval;
}

/** Axis ticks on round numbers, 0 first; the last one is at or above max. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(max, 4) / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= rough && Number.isInteger(s)) ?? 10 * pow;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max || ticks.length < 2) {
    ticks.push(ticks.length * step);
  }
  return ticks;
}

export function peak(buckets: ReportBucket[]): number {
  return buckets.reduce((m, b) => Math.max(m, b.total), 0);
}

export function successRate(success: number, failed: number): number | null {
  return success + failed ? (success / (success + failed)) * 100 : null;
}

/** Filter without its empty fields' noise: is anything besides the period set? */
export function hasFilters(f: ReportFilter): boolean {
  return !!(f.api || f.clientId || f.status || f.source || f.number);
}

/** Logged text for reading: indented when it is JSON, with photos and other very long values shortened. */
export function readable(text: string | null | undefined): string {
  if (!text) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(text), (_k, v) =>
      typeof v === 'string' && v.length > 500 ? `${v.slice(0, 60)}… (${v.length} characters)` : v, 2);
  } catch {
    return text;
  }
}
