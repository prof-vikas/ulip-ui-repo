import { ApiLimit } from '../../../core/api/rbac.models';
import { capError, limitChanges, usageLevel, usagePercent, warnError } from './limits.util';

const fastag: ApiLimit = {
  code: 'FASTAG', name: 'FASTag', apiIds: '1,8', dailyLimit: 50000, defaultClientLimit: null, warnPercent: 80,
  usedToday: 0, refusedToday: 0, remainingToday: 50000, clientCapsTotal: 0, overAllocated: false
};

describe('daily limits', () => {
  it('grades usage against the cap', () => {
    expect(usageLevel(10, null)).toBe('none');
    expect(usageLevel(79, 100)).toBe('ok');
    expect(usageLevel(80, 100)).toBe('warning');
    expect(usageLevel(100, 100)).toBe('full');
    expect(usageLevel(0, 0)).toBe('full');
  });

  it('keeps the bar within 0-100', () => {
    expect(usagePercent(5, null)).toBe(0);
    expect(usagePercent(0, 0)).toBe(100);
    expect(usagePercent(300, 100)).toBe(100);
  });

  it('sends only changed fields', () => {
    expect(limitChanges(fastag, { dailyLimit: 50000, defaultClientLimit: null, warnPercent: 80 })).toEqual({});
    expect(limitChanges(fastag, { dailyLimit: 50000, defaultClientLimit: 500, warnPercent: 80 })).toEqual({ defaultClientLimit: 500 });
  });

  it('removes a cap with a flag, and keeps 0 as a real cap', () => {
    expect(limitChanges(fastag, { dailyLimit: null, defaultClientLimit: null, warnPercent: 80 })).toEqual({ removeDailyLimit: true });
    expect(limitChanges(fastag, { dailyLimit: 0, defaultClientLimit: null, warnPercent: 80 })).toEqual({ dailyLimit: 0 });
  });

  it('validates input', () => {
    expect(capError(null)).toBe('');
    expect(capError(0)).toBe('');
    expect(capError(-1)).not.toBe('');
    expect(capError(1.5)).not.toBe('');
    expect(capError(100_000_001)).not.toBe('');
    expect(warnError(null)).not.toBe('');
    expect(warnError(100)).toBe('');
  });
});
