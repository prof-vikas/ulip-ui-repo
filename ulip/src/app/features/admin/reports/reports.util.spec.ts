import { addDays, axisTicks, daysIn, fitInterval, indiaToday, periodError, readable, successRate } from './reports.util';

describe('reports', () => {
  it('uses the day in India', () => {
    expect(indiaToday(new Date('2026-12-28T19:00:00Z'))).toBe('2026-12-29');
  });

  it('counts periods with both end days', () => {
    expect(daysIn('2026-12-01', '2026-12-01')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(periodError('2026-12-02', '2026-12-01')).not.toBe('');
    expect(periodError('', '2026-12-01')).not.toBe('');
    expect(periodError('2025-12-30', '2026-12-30')).toBe('');
    expect(periodError('2025-12-29', '2026-12-30')).not.toBe('');
  });

  it('switches long periods from days to weeks', () => {
    expect(fitInterval('day', '2026-12-01', '2026-12-29')).toBe('day');
    expect(fitInterval('day', '2026-01-01', '2026-12-29')).toBe('week');
    expect(fitInterval('month', '2026-01-01', '2026-12-29')).toBe('month');
  });

  it('puts whole round numbers on the axis', () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(9200)).toEqual([0, 2500, 5000, 7500, 10000]);
    expect(axisTicks(10)).toEqual([0, 5, 10]);
  });

  it('leaves calls without a code out of the success rate', () => {
    expect(successRate(3, 1)).toBe(75);
    expect(successRate(0, 0)).toBeNull();
  });

  it('indents JSON, shortens photos and keeps other text', () => {
    expect(readable('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(readable(JSON.stringify({ p: 'x'.repeat(900) }))).toContain('(900 characters)');
    expect(readable('not json')).toBe('not json');
    expect(readable(null)).toBe('');
  });
});
