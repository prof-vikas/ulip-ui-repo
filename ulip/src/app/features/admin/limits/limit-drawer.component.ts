import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ApiLimit, ClientLimit, LimitDayUsage } from '../../../core/api/rbac.models';
import { NotifyService } from '../../../shared/ui/notify.service';
import { CapForm, capError, limitChanges, warnError } from './limits.util';

type Tab = 'caps' | 'clients' | 'history';

/** Everything about one API's daily limit: its caps, its clients and its past days. */
@Component({
  selector: 'app-limit-drawer',
  standalone: false,
  template: `
    <app-dialog variant="drawer" [open]="true" [title]="limit.name" subtitle="Daily limit · counts restart at midnight IST"
                width="760px" (close)="close.emit()">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab" *ngFor="let t of tabs" [class.active]="tab === t.id"
                [attr.aria-selected]="tab === t.id" (click)="show(t.id)">{{ t.label }}</button>
      </div>

      <form id="cap-form" class="body" *ngIf="tab === 'caps'" (ngSubmit)="save()">
        <app-usage-meter [used]="limit.usedToday" [limit]="limit.dailyLimit" [warnPercent]="limit.warnPercent"></app-usage-meter>
        <label class="field first">
          <span class="field-label">Total daily cap</span>
          <input class="input" type="number" name="total" min="0" step="1" [(ngModel)]="form.dailyLimit" placeholder="No cap" />
          <span class="field-error" *ngIf="capErr(form.dailyLimit) as e">{{ e }}</span>
          <span class="field-hint">Calls a day for all clients together. Leave empty for no cap; 0 blocks the API.</span>
        </label>
        <label class="field">
          <span class="field-label">Default cap per client</span>
          <input class="input" type="number" name="client" min="0" step="1" [(ngModel)]="form.defaultClientLimit" placeholder="No cap" />
          <span class="field-error" *ngIf="capErr(form.defaultClientLimit) as e">{{ e }}</span>
          <span class="field-hint">Applies to every client without its own cap. Set one client's cap under Clients.</span>
        </label>
        <label class="field">
          <span class="field-label">Warn at (% of a cap)</span>
          <input class="input" type="number" name="warn" min="1" max="100" step="1" [(ngModel)]="form.warnPercent" />
          <span class="field-error" *ngIf="warnErr">{{ warnErr }}</span>
          <span class="field-hint">ULIP support gets one e-mail at this level and one when a cap is reached.</span>
        </label>
      </form>

      <div class="body" *ngIf="tab === 'clients'">
        <div class="alert alert-warning" *ngIf="limit.overAllocated">
          <app-icon name="alert" [size]="16"></app-icon>
          <span>Client caps add up to {{ limit.clientCapsTotal | number }}, more than the total cap. Clients can be refused before reaching their own cap.</span>
        </div>
        <label class="input-search find" *ngIf="clients.length">
          <app-icon name="search" [size]="16"></app-icon>
          <input class="input" placeholder="Search clients" [(ngModel)]="search" />
        </label>
        <app-empty-state *ngIf="loading" [loading]="true"></app-empty-state>
        <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load the clients" [text]="error"></app-empty-state>
        <app-empty-state *ngIf="!loading && !error && !filteredClients.length" icon="building" title="No clients match"></app-empty-state>
        <div class="table-wrap" *ngIf="!loading && !error && filteredClients.length">
          <table class="table">
            <thead><tr><th>Client</th><th>Used today</th><th class="num">Refused</th><th>Daily cap</th></tr></thead>
            <tbody>
              <tr *ngFor="let c of filteredClients; trackBy: byClient">
                <td class="cell-main">{{ c.clientName || 'Client #' + c.clientId }}</td>
                <td><app-usage-meter [used]="c.usedToday" [limit]="c.dailyLimit" [warnPercent]="limit.warnPercent"></app-usage-meter></td>
                <td class="num">{{ c.refusedToday | number }}</td>
                <td><app-client-cap [row]="c" [label]="c.clientName || 'client ' + c.clientId" (changed)="clientChanged($event)"></app-client-cap></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="body" *ngIf="tab === 'history'">
        <label class="days">
          <span class="field-label">Show</span>
          <select class="select" [ngModel]="days" (ngModelChange)="days = $event; loadHistory()">
            <option [ngValue]="7">Last 7 days</option>
            <option [ngValue]="30">Last 30 days</option>
            <option [ngValue]="90">Last 90 days</option>
          </select>
        </label>
        <app-empty-state *ngIf="loading" [loading]="true"></app-empty-state>
        <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load the history" [text]="error"></app-empty-state>
        <app-empty-state *ngIf="!loading && !error && !history.length" icon="chart" title="No calls in this period"></app-empty-state>
        <div class="table-wrap" *ngIf="!loading && !error && history.length">
          <table class="table">
            <thead><tr><th>Day</th><th class="num">Calls used</th><th class="bar-col"></th><th class="num">Refused</th></tr></thead>
            <tbody>
              <tr *ngFor="let d of history">
                <td class="nowrap">{{ d.day | date: 'EEE, d MMM y' }}</td>
                <td class="num">{{ d.used | number }}</td>
                <td class="bar-col" aria-hidden="true"><span class="bar" [style.width.%]="(d.used / peak) * 100"></span></td>
                <td class="num">{{ d.refused | number }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div dialog-footer>
        <button type="button" class="btn btn-ghost" (click)="close.emit()">Close</button>
        <button type="submit" form="cap-form" class="btn btn-primary" *ngIf="tab === 'caps'" [disabled]="!canSave || saving">
          <span class="btn-spinner" *ngIf="saving"></span> Save caps
        </button>
      </div>
    </app-dialog>
  `,
  styles: [`
    .body { margin-top: 18px; }
    .first { margin-top: 18px; }
    .find { margin-bottom: 12px; max-width: 320px; }
    .days { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
    .days .select { width: 170px; }
    .nowrap { white-space: nowrap; }
    .bar-col { width: 40%; min-width: 120px; }
    .bar { display: block; height: 8px; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--color-primary); }
  `]
})
export class LimitDrawerComponent implements OnInit {
  @Input({ required: true }) limit!: ApiLimit;
  @Input() tab: Tab = 'caps';
  @Output() changed = new EventEmitter<ApiLimit>();
  /** Client caps changed: the list's totals need a reload. */
  @Output() clientsChanged = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();

  readonly tabs: { id: Tab; label: string }[] = [
    { id: 'caps', label: 'Caps' }, { id: 'clients', label: 'Clients' }, { id: 'history', label: 'History' }
  ];
  readonly capErr = capError;

  form: CapForm = { dailyLimit: null, defaultClientLimit: null, warnPercent: 80 };
  saving = false;

  clients: ClientLimit[] = [];
  search = '';
  history: LimitDayUsage[] = [];
  days = 30;
  peak = 1;
  loading = false;
  error = '';

  constructor(private api: RbacApiService, private notify: NotifyService) {}

  ngOnInit(): void {
    this.resetForm(this.limit);
    this.show(this.tab);
  }

  get warnErr(): string {
    return warnError(this.form.warnPercent);
  }

  get canSave(): boolean {
    return !capError(this.form.dailyLimit) && !capError(this.form.defaultClientLimit) && !this.warnErr
      && Object.keys(limitChanges(this.limit, this.form)).length > 0;
  }

  get filteredClients(): ClientLimit[] {
    const q = this.search.trim().toLowerCase();
    return this.clients.filter(c => !q || `${c.clientName ?? ''} ${c.clientId}`.toLowerCase().includes(q));
  }

  show(tab: Tab): void {
    this.tab = tab;
    this.error = '';
    if (tab === 'clients') {
      this.loadClients();
    } else if (tab === 'history') {
      this.loadHistory();
    }
  }

  async save(): Promise<void> {
    if (!this.canSave || this.saving) {
      return;
    }
    const body = limitChanges(this.limit, this.form);
    if (body.dailyLimit !== undefined && body.dailyLimit <= this.limit.usedToday) {
      const { ok } = await this.notify.confirm({
        title: body.dailyLimit === 0 ? `Block ${this.limit.name}?` : 'Stop calls for today?',
        text: `${this.limit.usedToday.toLocaleString('en-IN')} calls were already made today. With a cap of `
          + `${body.dailyLimit.toLocaleString('en-IN')}, every further call is refused ${body.dailyLimit === 0 ? 'until the cap is raised' : 'until midnight IST'}.`,
        confirmLabel: 'Save anyway',
        danger: true
      });
      if (!ok) {
        return;
      }
    }
    this.saving = true;
    this.api.updateLimit(this.limit.code, body).pipe(finalize(() => (this.saving = false))).subscribe({
      next: updated => {
        this.resetForm(updated);
        this.changed.emit(updated);
        this.notify.success('Caps saved. They apply from the next call.');
      },
      error: err => this.notify.error(errorMessage(err))
    });
  }

  clientChanged(updated: ClientLimit): void {
    this.clients = this.clients.map(c => (c.clientId === updated.clientId ? updated : c));
    this.clientsChanged.emit();
  }

  loadHistory(): void {
    const days = this.days;
    this.loading = true;
    this.error = '';
    this.api.limitHistory(this.limit.code, days).pipe(finalize(() => this.done('history'))).subscribe({
      next: h => {
        if (days === this.days) {
          this.history = h;
          this.peak = Math.max(1, ...h.map(d => d.used));
        }
      },
      error: err => this.tab === 'history' && (this.error = errorMessage(err))
    });
  }

  byClient(_: number, c: ClientLimit): number {
    return c.clientId;
  }

  private loadClients(): void {
    this.loading = true;
    this.api.limitClients(this.limit.code).pipe(finalize(() => this.done('clients'))).subscribe({
      next: c => (this.clients = c),
      error: err => this.tab === 'clients' && (this.error = errorMessage(err))
    });
  }

  private done(tab: Tab): void {
    if (this.tab === tab) {
      this.loading = false;
    }
  }

  private resetForm(l: ApiLimit): void {
    this.form = { dailyLimit: l.dailyLimit, defaultClientLimit: l.defaultClientLimit, warnPercent: l.warnPercent };
  }
}
