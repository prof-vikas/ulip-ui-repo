import { ApiLimit, ApiLimitUpdate } from '../../../core/api/rbac.models';

/** Largest cap ulip-rbac accepts. */
export const MAX_CAP = 100_000_000;

export type UsageLevel = 'none' | 'ok' | 'warning' | 'full';

/** Values of the cap form; an empty number input gives null, which means "no cap". */
export interface CapForm {
  dailyLimit: number | null;
  defaultClientLimit: number | null;
  warnPercent: number | null;
}

export function usageLevel(used: number, limit: number | null, warnPercent = 80): UsageLevel {
  if (limit == null) {
    return 'none';
  }
  if (used >= limit) {
    return 'full';
  }
  return used * 100 >= limit * warnPercent ? 'warning' : 'ok';
}

export function usagePercent(used: number, limit: number | null): number {
  if (limit == null) {
    return 0;
  }
  return limit === 0 ? 100 : Math.min(100, (used / limit) * 100);
}

/** Empty is valid here (= no cap); 0 is valid and blocks the API. */
export function capError(value: number | null | undefined): string {
  if (value == null) {
    return '';
  }
  if (!Number.isInteger(value) || value < 0) {
    return 'Enter a whole number, 0 or more.';
  }
  return value > MAX_CAP ? `The highest cap is ${MAX_CAP.toLocaleString('en-IN')}.` : '';
}

export function warnError(value: number | null): string {
  return value != null && Number.isInteger(value) && value >= 1 && value <= 100 ? '' : 'Enter a whole number from 1 to 100.';
}

/** Only what changed, so a cap another admin edited meanwhile is not overwritten. */
export function limitChanges(old: ApiLimit, form: CapForm): ApiLimitUpdate {
  const body: ApiLimitUpdate = {};
  if (form.dailyLimit !== old.dailyLimit) {
    if (form.dailyLimit == null) {
      body.removeDailyLimit = true;
    } else {
      body.dailyLimit = form.dailyLimit;
    }
  }
  if (form.defaultClientLimit !== old.defaultClientLimit) {
    if (form.defaultClientLimit == null) {
      body.removeDefaultClientLimit = true;
    } else {
      body.defaultClientLimit = form.defaultClientLimit;
    }
  }
  if (form.warnPercent != null && form.warnPercent !== old.warnPercent) {
    body.warnPercent = form.warnPercent;
  }
  return body;
}
