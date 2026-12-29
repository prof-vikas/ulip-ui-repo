import { Component, OnInit } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ApiLimit } from '../../../core/api/rbac.models';
import { NotifyService } from '../../../shared/ui/notify.service';
import { capError, usageLevel } from './limits.util';

@Component({
  selector: 'app-limits',
  standalone: false,
  template: `
    <div class="page">
      <app-page-header title="Daily Limits" eyebrow="Administration"
        description="How many live calls each API and each client may make a day. Changes apply from the next call; counts restart at midnight IST.">
        <button class="btn" [disabled]="loading" (click)="load()"><app-icon name="refresh" [size]="16"></app-icon> Refresh</button>
        <button class="btn" [disabled]="loading || !rows.length" (click)="openBulk()"><app-icon name="layers" [size]="16"></app-icon> Same cap for all</button>
      </app-page-header>

      <div class="tabs views" role="tablist">
        <button type="button" role="tab" class="tab" [class.active]="view === 'api'" [attr.aria-selected]="view === 'api'" (click)="showApis()">By API</button>
        <button type="button" role="tab" class="tab" [class.active]="view === 'client'" [attr.aria-selected]="view === 'client'" (click)="view = 'client'">By client</button>
      </div>

      <app-client-limits *ngIf="view === 'client'" [listFrom]="rows[0]?.code"></app-client-limits>

      <div class="panel" *ngIf="view === 'api'">
        <div class="panel-head">
          <label class="input-search search">
            <app-icon name="search" [size]="16"></app-icon>
            <input class="input" placeholder="Search APIs" [(ngModel)]="search" />
          </label>
          <label class="check"><input type="checkbox" [(ngModel)]="onlyCapped" /> With a cap only</label>
        </div>

        <app-empty-state *ngIf="loading && !rows.length" [loading]="true"></app-empty-state>
        <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load the limits" [text]="error"></app-empty-state>
        <app-empty-state *ngIf="!loading && !error && !filtered.length" icon="gauge" title="No APIs match"></app-empty-state>

        <div class="table-wrap" *ngIf="!error && filtered.length">
          <table class="table">
            <thead>
              <tr><th>API</th><th>Used today</th><th class="num">Remaining</th><th class="num">Refused</th><th class="num">Default per client</th><th></th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of filtered; trackBy: byCode">
                <td>
                  <div class="cell-main">{{ r.name }}</div>
                  <div class="cell-sub over" *ngIf="r.overAllocated">Client caps exceed the total</div>
                </td>
                <td><app-usage-meter [used]="r.usedToday" [limit]="r.dailyLimit" [warnPercent]="r.warnPercent"></app-usage-meter></td>
                <td class="num">{{ r.remainingToday === null ? '—' : (r.remainingToday | number) }}</td>
                <td class="num">{{ r.refusedToday | number }}</td>
                <td class="num">{{ r.defaultClientLimit === null ? 'No cap' : (r.defaultClientLimit | number) }}</td>
                <td class="actions">
                  <button class="btn btn-ghost btn-sm" (click)="open(r, 'caps')"><app-icon name="edit" [size]="14"></app-icon> Caps</button>
                  <button class="btn btn-ghost btn-sm" (click)="open(r, 'clients')"><app-icon name="building" [size]="14"></app-icon> Clients</button>
                  <button class="btn btn-ghost btn-sm" (click)="open(r, 'history')"><app-icon name="chart" [size]="14"></app-icon> History</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <app-limit-drawer *ngIf="selected as s" [limit]="s" [tab]="drawerTab" (changed)="replace($event)" (clientsChanged)="load()"
                      (close)="selected = null"></app-limit-drawer>

    <app-dialog [open]="bulkOpen" title="Same cap for all APIs" subtitle="Leave a field empty to keep it as it is." (close)="bulkOpen = false">
      <label class="field">
        <span class="field-label">Total daily cap</span>
        <input class="input" type="number" min="0" step="1" [(ngModel)]="bulk.dailyLimit" placeholder="Unchanged" />
        <span class="field-error" *ngIf="capErr(bulk.dailyLimit) as e">{{ e }}</span>
      </label>
      <label class="field">
        <span class="field-label">Default cap per client</span>
        <input class="input" type="number" min="0" step="1" [(ngModel)]="bulk.defaultClientLimit" placeholder="Unchanged" />
        <span class="field-error" *ngIf="capErr(bulk.defaultClientLimit) as e">{{ e }}</span>
      </label>
      <label class="check"><input type="checkbox" [(ngModel)]="bulk.overwrite" /> Also replace caps that are already set</label>
      <div class="alert alert-warning bulk-note" *ngIf="bulk.overwrite">
        <app-icon name="alert" [size]="16"></app-icon>
        <span>This replaces the existing caps too: {{ cappedNames || 'none are set yet' }}. Caps set for single clients stay.</span>
      </div>
      <div dialog-footer>
        <button class="btn btn-ghost" (click)="bulkOpen = false">Cancel</button>
        <button class="btn btn-primary" [disabled]="!canApply || applying" (click)="applyToAll()">
          <span class="btn-spinner" *ngIf="applying"></span> Apply to all APIs
        </button>
      </div>
    </app-dialog>
  `,
  styles: [`
    .views { margin-bottom: 16px; }
    .search { flex: 1; max-width: 380px; }
    .over { color: var(--color-warning); }
    .bulk-note { margin: 14px 0 0; }
  `]
})
export class LimitsComponent implements OnInit {
  readonly capErr = capError;
  view: 'api' | 'client' = 'api';
  rows: ApiLimit[] = [];
  search = '';
  onlyCapped = false;
  loading = true;
  error = '';

  selected: ApiLimit | null = null;
  drawerTab: 'caps' | 'clients' | 'history' = 'caps';

  bulkOpen = false;
  applying = false;
  bulk: { dailyLimit: number | null; defaultClientLimit: number | null; overwrite: boolean } =
    { dailyLimit: null, defaultClientLimit: null, overwrite: false };

  constructor(private api: RbacApiService, private notify: NotifyService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.api.limits().pipe(finalize(() => (this.loading = false))).subscribe({
      next: rows => this.setRows(rows),
      error: err => (this.error = errorMessage(err))
    });
  }

  /** Capped APIs first, those closest to their cap on top. */
  get filtered(): ApiLimit[] {
    const q = this.search.trim().toLowerCase();
    const rank = (r: ApiLimit) => ['full', 'warning', 'ok', 'none'].indexOf(usageLevel(r.usedToday, r.dailyLimit, r.warnPercent));
    return this.rows
      .filter(r => (!this.onlyCapped || r.dailyLimit !== null || r.defaultClientLimit !== null)
        && (!q || `${r.name} ${r.code}`.toLowerCase().includes(q)))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }

  get cappedNames(): string {
    return this.rows.filter(r => r.dailyLimit !== null || r.defaultClientLimit !== null).map(r => r.name).join(', ');
  }

  get canApply(): boolean {
    const { dailyLimit, defaultClientLimit } = this.bulk;
    return (dailyLimit !== null || defaultClientLimit !== null) && !capError(dailyLimit) && !capError(defaultClientLimit);
  }

  showApis(): void {
    this.view = 'api';
    this.load(); // caps may have changed in the client view
  }

  open(r: ApiLimit, tab: 'caps' | 'clients' | 'history'): void {
    this.drawerTab = tab;
    this.selected = r;
  }

  replace(updated: ApiLimit): void {
    this.setRows(this.rows.map(r => (r.code === updated.code ? updated : r)));
  }

  openBulk(): void {
    this.bulk = { dailyLimit: null, defaultClientLimit: null, overwrite: false };
    this.bulkOpen = true;
  }

  applyToAll(): void {
    if (!this.canApply || this.applying) {
      return;
    }
    this.applying = true;
    const { dailyLimit, defaultClientLimit, overwrite } = this.bulk;
    this.api.applyLimitsToAll({ dailyLimit: dailyLimit ?? undefined, defaultClientLimit: defaultClientLimit ?? undefined, overwrite })
      .pipe(finalize(() => (this.applying = false)))
      .subscribe({
        next: rows => {
          this.setRows(rows);
          this.bulkOpen = false;
          this.notify.success('Caps applied to all APIs.');
        },
        error: err => this.notify.error(errorMessage(err))
      });
  }

  byCode(_: number, r: ApiLimit): string {
    return r.code;
  }

  private setRows(rows: ApiLimit[]): void {
    this.rows = rows;
    this.selected = this.selected && (rows.find(r => r.code === this.selected!.code) ?? null);
  }
}
