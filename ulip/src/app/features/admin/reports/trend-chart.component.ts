import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ReportBucket } from '../../../core/api/rbac.models';
import { Interval, axisTicks, peak } from './reports.util';

/** Calls per day, week or month as stacked columns: successful, failed and (old rows) without a code. */
@Component({
  selector: 'app-trend-chart',
  standalone: false,
  template: `
    <div class="legend">
      <span><i class="ok"></i>Successful</span>
      <span><i class="bad"></i>Failed</span>
      <span *ngIf="hasUnknown"><i class="unk"></i>Not recorded</span>
    </div>
    <div class="plot" (mouseleave)="hover = null">
      <div class="grid-line" *ngFor="let t of ticks" [style.bottom.%]="(t / top) * 100"><span>{{ tick(t) }}</span></div>
      <div class="cols">
        <button type="button" class="col" *ngFor="let b of buckets; let i = index" [class.on]="hover === i"
                [attr.aria-label]="label(b)" (mouseenter)="hover = i" (focus)="hover = i" (blur)="hover = null"
                (click)="pick.emit(b)">
          <span class="stack" [style.height.%]="(b.total / top) * 100">
            <span class="unk" *ngIf="b.unknown" [style.flexGrow]="b.unknown"></span>
            <span class="bad" *ngIf="b.failed" [style.flexGrow]="b.failed"></span>
            <span class="ok" *ngIf="b.success" [style.flexGrow]="b.success"></span>
          </span>
        </button>
      </div>
      <div class="tip" *ngIf="hover !== null && buckets[hover] as b" [style.left.%]="((hover! + 0.5) / buckets.length) * 100"
           [class.left]="hover! > buckets.length / 2">
        <div class="tip-title">{{ title(b) }}</div>
        <div><strong>{{ b.total | number }}</strong> calls</div>
        <div><i class="ok"></i><strong>{{ b.success | number }}</strong> successful</div>
        <div><i class="bad"></i><strong>{{ b.failed | number }}</strong> failed</div>
        <div *ngIf="b.unknown"><i class="unk"></i><strong>{{ b.unknown | number }}</strong> not recorded</div>
      </div>
    </div>
    <div class="x" aria-hidden="true">
      <span *ngFor="let b of buckets; let i = index"><em *ngIf="i % every === 0">{{ b.from | date: (interval === 'month' ? 'MMM yy' : 'd MMM') }}</em></span>
    </div>
  `,
  styles: [`
    :host { display: block; --ok: #257de0; --bad: #f47230; --unk: #a3a6ab; }
    :host-context([data-theme='dark']) { --ok: #338ced; --bad: #e76624; --unk: #7d8289; }
    i.ok, .stack .ok { background: var(--ok); } i.bad, .stack .bad { background: var(--bad); } i.unk, .stack .unk { background: var(--unk); }
    .legend { display: flex; gap: 16px; font-size: 12.5px; color: var(--color-text-muted); margin-bottom: 16px; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
    .plot { position: relative; height: 240px; margin-left: 48px; }
    .grid-line { position: absolute; left: 0; right: 0; border-top: 1px solid var(--color-border-subtle); }
    .grid-line span { position: absolute; right: 100%; top: -8px; margin-right: 8px; font-size: 11.5px; line-height: 16px;
                      color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
    .cols { position: absolute; inset: 0; display: flex; }
    .col { flex: 1 1 0; min-width: 0; height: 100%; padding: 0 1px; border: 0; background: none; cursor: pointer;
           display: flex; align-items: flex-end; justify-content: center; }
    .col.on { background: var(--color-surface-alt); }
    .col:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
    .stack { width: 100%; max-width: 24px; display: flex; flex-direction: column; gap: 2px; border-radius: 4px 4px 0 0; overflow: hidden; }
    .stack span { flex: 0 0 0; min-height: 2px; }
    .tip { position: absolute; top: 0; z-index: 2; margin-left: 14px; pointer-events: none; white-space: nowrap; font-size: 12.5px; line-height: 1.7;
           padding: 8px 12px; background: var(--color-surface); color: var(--color-text-muted); border: 1px solid var(--color-border);
           border-radius: var(--radius-sm); box-shadow: var(--shadow-md); }
    .tip.left { transform: translateX(calc(-100% - 28px)); }
    .tip strong { color: var(--color-text); }
    .tip-title { font-weight: 600; }
    .tip i { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: 6px; vertical-align: middle; }
    .x { display: flex; margin: 6px 0 0 48px; height: 16px; }
    .x span { flex: 1 1 0; min-width: 0; position: relative; }
    .x em { position: absolute; left: 50%; transform: translateX(-50%); font-style: normal; font-size: 11.5px; color: var(--color-text-muted); white-space: nowrap; }
  `]
})
export class TrendChartComponent {
  @Input() interval: Interval = 'day';
  @Output() pick = new EventEmitter<ReportBucket>();

  buckets: ReportBucket[] = [];
  ticks: number[] = [0, 1];
  top = 1;
  every = 1;
  hasUnknown = false;
  hover: number | null = null;

  @Input() set data(value: ReportBucket[]) {
    this.buckets = value;
    this.ticks = axisTicks(peak(value));
    this.top = this.ticks[this.ticks.length - 1];
    this.every = Math.max(1, Math.ceil(value.length / 10));
    this.hasUnknown = value.some(b => b.unknown > 0);
    this.hover = null;
  }

  tick(n: number): string {
    return this.top < 10_000 ? n.toLocaleString('en-US') : n === 0 ? '0' : `${n / 1000}K`;
  }

  title(b: ReportBucket): string {
    const day = (d: string) =>
      new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    return b.from === b.to ? day(b.from) : `${day(b.from)} – ${day(b.to)}`;
  }

  label(b: ReportBucket): string {
    return `${this.title(b)}: ${b.total} calls, ${b.success} successful, ${b.failed} failed. Show these calls.`;
  }
}
