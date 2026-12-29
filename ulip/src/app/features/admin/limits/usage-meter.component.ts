import { Component, Input } from '@angular/core';
import { UsageLevel, usageLevel, usagePercent } from './limits.util';

/** "120 of 50,000" with a bar that turns amber near the cap and red at it. */
@Component({
  selector: 'app-usage-meter',
  standalone: false,
  template: `
    <div class="um" [attr.data-level]="level">
      <div class="um-text">
        <strong>{{ used | number }}</strong>
        <span *ngIf="limit !== null"> of {{ limit | number }}</span>
        <span *ngIf="limit === null"> · no cap</span>
        <span class="um-flag" *ngIf="level === 'full'">{{ limit === 0 ? 'Blocked' : 'Reached' }}</span>
      </div>
      <div class="um-bar" *ngIf="limit !== null" aria-hidden="true"><span [style.width.%]="percent"></span></div>
    </div>
  `,
  styles: [`
    .um { min-width: 150px; font-variant-numeric: tabular-nums; }
    .um-text { font-size: 13px; color: var(--color-text-muted); white-space: nowrap; }
    .um-text strong { color: var(--color-text); }
    .um-flag { margin-left: 6px; font-weight: 600; color: var(--color-error); }
    .um-bar { height: 5px; margin-top: 6px; border-radius: var(--radius-pill); background: var(--color-border); overflow: hidden; }
    .um-bar span { display: block; height: 100%; border-radius: inherit; background: var(--color-success); }
    [data-level='warning'] .um-bar span { background: var(--color-warning); }
    [data-level='full'] .um-bar span { background: var(--color-error); }
  `]
})
export class UsageMeterComponent {
  @Input() used = 0;
  @Input() limit: number | null = null;
  @Input() warnPercent = 80;

  get level(): UsageLevel {
    return usageLevel(this.used, this.limit, this.warnPercent);
  }

  get percent(): number {
    return usagePercent(this.used, this.limit);
  }
}
