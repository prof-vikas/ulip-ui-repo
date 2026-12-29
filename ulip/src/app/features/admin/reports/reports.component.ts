import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ReportBucket, ReportCall, ReportFilter, ReportKind, ReportOptions, ReportSummary } from '../../../core/api/rbac.models';
import { Interval, MAX_DAILY, addDays, daysIn, fitInterval, hasFilters, indiaToday, periodError, successRate } from './reports.util';

/** Usage graphs and the call log for client calls and for Surepass; everything follows the one filter row. */
@Component({
  selector: 'app-reports',
  standalone: false,
  template: `
    <div class="page">
      <app-page-header title="Reports" eyebrow="Administration"
        description="Every logged call, by day in India time. Click a column, a row or a call to look closer."></app-page-header>

      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab" [class.active]="kind === 'calls'" [attr.aria-selected]="kind === 'calls'" (click)="open('calls')">All API calls</button>
        <button type="button" role="tab" class="tab" [class.active]="kind === 'surepass'" [attr.aria-selected]="kind === 'surepass'" (click)="open('surepass')">Surepass calls</button>
      </div>

      <form class="filters" (ngSubmit)="apply()">
        <label><span class="field-label">Period</span>
          <select class="select" name="preset" [ngModel]="preset" (ngModelChange)="usePreset($event)">
            <option [ngValue]="1">Today</option><option [ngValue]="7">Last 7 days</option><option [ngValue]="30">Last 30 days</option>
            <option [ngValue]="90">Last 90 days</option><option [ngValue]="365">Last 365 days</option><option [ngValue]="0">Custom</option>
          </select></label>
        <label><span class="field-label">From</span><input class="input" type="date" name="from" [(ngModel)]="filter.from" [max]="today" (change)="datesChanged()" /></label>
        <label><span class="field-label">To</span><input class="input" type="date" name="to" [(ngModel)]="filter.to" [max]="today" (change)="datesChanged()" /></label>
        <label><span class="field-label">API</span>
          <select class="select" name="api" [(ngModel)]="filter.api" (ngModelChange)="apply()">
            <option value="">All APIs</option><option *ngFor="let o of options.apis" [value]="o.id">{{ o.name }}</option>
          </select></label>
        <label><span class="field-label">Client</span>
          <select class="select" name="client" [(ngModel)]="filter.clientId" (ngModelChange)="apply()">
            <option value="">All clients</option><option *ngFor="let o of options.clients" [value]="o.id">{{ o.name }}</option>
            <option value="0">Users without a client</option>
          </select></label>
        <label><span class="field-label">Response status</span>
          <select class="select" name="status" [(ngModel)]="filter.status" (ngModelChange)="apply()">
            <option value="">All</option><option value="success">Successful</option><option value="failed">Failed</option>
            <option *ngFor="let s of options.statuses" [value]="s">{{ s === 'none' ? 'Not recorded' : s }}</option>
          </select></label>
        <label><span class="field-label">Source</span>
          <select class="select" name="source" [(ngModel)]="filter.source" (ngModelChange)="apply()">
            <option value="">All sources</option><option *ngFor="let s of options.sources" [value]="s">{{ s === 'none' ? 'Not recorded' : s }}</option>
          </select></label>
        <label><span class="field-label">Vehicle / licence</span><input class="input" name="number" [(ngModel)]="filter.number" (change)="apply()" placeholder="Full number" /></label>
        <button type="button" class="btn btn-ghost" *ngIf="filtered" (click)="clear()">Clear filters</button>
        <button type="button" class="btn btn-ghost" *ngIf="before" (click)="back()"><app-icon name="chevron-left" [size]="16"></app-icon> Back to {{ before.from | date: 'd MMM' }} – {{ before.to | date: 'd MMM' }}</button>
      </form>
      <div class="field-error" *ngIf="invalid" role="alert">{{ invalid }}</div>

      <app-empty-state *ngIf="loading && !summary" [loading]="true"></app-empty-state>
      <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load the report" [text]="error">
        <button type="button" class="btn" (click)="load()">Try again</button></app-empty-state>

      <div *ngIf="summary as s" class="body" [class.stale]="loading" [attr.aria-busy]="loading">
        <div class="grid grid-4">
          <div class="panel tile"><div class="stat-value">{{ s.totals.total | number }}</div><div class="stat-label">{{ kind === 'calls' ? 'API calls' : 'Surepass calls' }}</div></div>
          <div class="panel tile"><div class="stat-value">{{ rate }}</div><div class="stat-label">Successful ({{ s.totals.success | number }})</div></div>
          <div class="panel tile"><div class="stat-value">{{ s.totals.failed | number }}</div><div class="stat-label">Failed{{ s.totals.unknown ? ', and ' + (s.totals.unknown | number) + ' not recorded' : '' }}</div></div>
          <div class="panel tile"><div class="stat-value">{{ s.totals.avgMs === null ? '—' : (s.totals.avgMs / 1000 | number: '1.1-1') + ' s' }}</div><div class="stat-label">Average response time</div></div>
        </div>

        <div class="panel" *ngIf="!s.totals.total"><app-empty-state icon="chart" title="No calls match" text="Try a longer period or fewer filters."></app-empty-state></div>

        <ng-container *ngIf="s.totals.total">
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Calls per {{ shownInterval }}</h2>
              <div class="toolbar">
                <div class="tabs">
                  <button type="button" class="tab" *ngFor="let i of intervals" [class.active]="shownInterval === i.id" [attr.aria-pressed]="shownInterval === i.id"
                          [disabled]="i.id === 'day' && tooLong" [title]="i.id === 'day' && tooLong ? 'Daily columns fit up to ' + maxDaily + ' days' : ''" (click)="setInterval(i.id)">{{ i.label }}</button>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" (click)="asTable = !asTable">{{ asTable ? 'Show graph' : 'Show table' }}</button>
              </div>
            </div>
            <div class="panel-pad" *ngIf="!asTable"><app-trend-chart [data]="s.trend" [interval]="shownInterval" (pick)="zoom($event)"></app-trend-chart></div>
            <div class="table-wrap trend-table" *ngIf="asTable"><table class="table">
              <thead><tr><th>Period</th><th class="num">Calls</th><th class="num">Successful</th><th class="num">Failed</th><th class="num">Not recorded</th></tr></thead>
              <tbody><tr *ngFor="let b of s.trend">
                <td>{{ b.from | date: 'd MMM y' }}{{ b.from === b.to ? '' : ' – ' + (b.to | date: 'd MMM y') }}</td>
                <td class="num">{{ b.total | number }}</td><td class="num">{{ b.success | number }}</td><td class="num">{{ b.failed | number }}</td><td class="num">{{ b.unknown | number }}</td>
              </tr></tbody></table></div>
          </div>

          <div class="grid grid-2 groups">
            <app-report-groups title="By API" column="API" [groups]="s.byApi" [selected]="filter.api" (pick)="toggle('api', $event)"></app-report-groups>
            <app-report-groups title="By client" column="Client" [groups]="s.byClient" [selected]="filter.clientId" (pick)="toggle('clientId', $event)"></app-report-groups>
            <app-report-groups title="By response status" [column]="kind === 'calls' ? 'Code' : 'HTTP status'" [groups]="s.byStatus" [selected]="filter.status" (pick)="toggle('status', $event)"></app-report-groups>
            <app-report-groups title="By source" column="Source" [groups]="s.bySource" [selected]="filter.source" (pick)="toggle('source', $event)"></app-report-groups>
          </div>

          <div class="panel" #list>
            <div class="panel-head"><h2 class="panel-title">{{ kind === 'calls' ? 'API calls' : 'Surepass calls' }}</h2></div>
            <app-empty-state *ngIf="listError" [error]="true" title="Couldn't load the calls" [text]="listError"></app-empty-state>
            <div class="table-wrap" *ngIf="!listError"><table class="table">
              <thead><tr><th>Time</th><th>API</th><th>Client</th><th>Vehicle / licence</th><th>Status</th><th>Source</th><th class="num">Took</th></tr></thead>
              <tbody><tr *ngFor="let c of calls" class="row" (click)="show(c)">
                <td class="nowrap"><button type="button" class="link" (click)="show(c); $event.stopPropagation()">{{ c.time | date: 'd MMM y, h:mm:ss a' }}</button></td>
                <td class="nowrap">{{ c.api || '—' }}</td><td class="nowrap">{{ c.client || '—' }}</td><td class="mono">{{ c.number || '—' }}</td>
                <td><app-call-status [success]="c.success" [code]="c.code"></app-call-status><div class="cell-sub" *ngIf="c.message">{{ c.message }}</div></td>
                <td>{{ c.source || 'Not recorded' }}</td><td class="num nowrap">{{ c.ms === null ? '—' : (c.ms / 1000 | number: '1.1-1') + ' s' }}</td>
              </tr></tbody></table></div>
            <app-pager [page]="page" [size]="size" [total]="total" (pageChange)="loadCalls($event)"></app-pager>
          </div>
        </ng-container>
      </div>
    </div>
    <app-call-drawer *ngIf="opened !== null" [kind]="kind" [callId]="opened" (close)="opened = null"></app-call-drawer>
  `,
  styles: [`
    .filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin: 16px 0; }
    .filters label { display: flex; flex-direction: column; gap: 5px; }
    .filters .select, .filters .input { width: 150px; }
    .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; transition: opacity var(--transition-base); }
    .body.stale { opacity: 0.55; }
    @media (max-width: 1360px) { .groups { grid-template-columns: minmax(0, 1fr); } }
    .tile { padding: 16px 20px; }
    .panel-title { margin: 0; }
    .panel-title::first-letter { text-transform: uppercase; }
    .trend-table { max-height: 330px; overflow-y: auto; }
    .tab:disabled { opacity: 0.45; cursor: not-allowed; }
    .row { cursor: pointer; }
    .nowrap { white-space: nowrap; }
    .link { padding: 0; border: 0; background: none; font: inherit; color: var(--color-text); cursor: pointer; }
    .cell-sub { max-width: 260px; overflow-wrap: anywhere; }
  `]
})
export class ReportsComponent implements OnInit {
  @ViewChild('list') list?: ElementRef<HTMLElement>;

  readonly intervals: { id: Interval; label: string }[] = [
    { id: 'day', label: 'Daily' }, { id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }
  ];
  readonly maxDaily = MAX_DAILY;
  readonly size = 25;
  readonly today = indiaToday();

  kind: ReportKind = 'calls';
  preset = 30;
  filter: ReportFilter = this.empty(addDays(this.today, -29), this.today);
  /** The period before a column was clicked. */
  before: { from: string; to: string; preset: number } | null = null;
  interval: Interval = 'day';
  shownInterval: Interval = 'day';
  asTable = false;

  options: ReportOptions = { apis: [], clients: [], sources: [], statuses: [] };
  summary: ReportSummary | null = null;
  calls: ReportCall[] = [];
  page = 0;
  total = 0;
  loading = false;
  error = '';
  listError = '';
  invalid = '';
  opened: number | null = null;

  private summarySub?: Subscription;
  private callsSub?: Subscription;
  private optionsSub?: Subscription;

  constructor(private api: RbacApiService) {}

  ngOnInit(): void {
    this.periodChanged();
  }

  get filtered(): boolean {
    return hasFilters(this.filter);
  }

  get tooLong(): boolean {
    return daysIn(this.filter.from, this.filter.to) > MAX_DAILY;
  }

  get rate(): string {
    const r = this.summary && successRate(this.summary.totals.success, this.summary.totals.failed);
    return r === null ? '—' : `${r.toFixed(1)}%`;
  }

  open(kind: ReportKind): void {
    if (kind !== this.kind) {
      this.kind = kind;
      this.summary = null;
      this.filter = this.empty(this.filter.from, this.filter.to);
      this.periodChanged();
    }
  }

  usePreset(days: number): void {
    this.preset = days;
    if (days) {
      this.before = null;
      this.filter.from = addDays(this.today, 1 - days);
      this.filter.to = this.today;
      this.periodChanged();
    }
  }

  datesChanged(): void {
    this.preset = 0;
    this.before = null;
    this.periodChanged();
  }

  zoom(b: ReportBucket): void {
    if (b.from !== this.filter.from || b.to !== this.filter.to) {
      this.before ??= { from: this.filter.from, to: this.filter.to, preset: this.preset };
      this.preset = 0;
      this.filter.from = b.from;
      this.filter.to = b.to;
      this.periodChanged();
    }
    this.list?.nativeElement.scrollIntoView({ block: 'start' });
  }

  back(): void {
    if (this.before) {
      this.filter.from = this.before.from;
      this.filter.to = this.before.to;
      this.preset = this.before.preset;
      this.before = null;
      this.periodChanged();
    }
  }

  toggle(field: 'api' | 'clientId' | 'status' | 'source', key: string): void {
    this.filter[field] = String(this.filter[field]) === key ? '' : key;
    this.apply();
  }

  clear(): void {
    this.filter = this.empty(this.filter.from, this.filter.to);
    this.apply();
  }

  setInterval(i: Interval): void {
    this.interval = i;
    this.load();
  }

  apply(): void {
    this.invalid = periodError(this.filter.from, this.filter.to);
    if (!this.invalid) {
      this.load();
      this.loadCalls(0);
    }
  }

  load(): void {
    this.summarySub?.unsubscribe();
    this.loading = true;
    this.error = '';
    const interval = fitInterval(this.interval, this.filter.from, this.filter.to);
    this.summarySub = this.api.reportSummary(this.kind, this.filter, interval).pipe(finalize(() => (this.loading = false))).subscribe({
      next: s => {
        this.summary = s;
        this.shownInterval = interval;
      },
      error: err => {
        this.summary = null;
        this.error = errorMessage(err);
      }
    });
  }

  loadCalls(page: number): void {
    this.callsSub?.unsubscribe();
    this.listError = '';
    this.callsSub = this.api.reportCalls(this.kind, this.filter, page, this.size).subscribe({
      next: p => {
        this.calls = p.items;
        this.page = p.page;
        this.total = p.total;
      },
      error: err => {
        this.calls = [];
        this.total = 0;
        this.listError = errorMessage(err);
      }
    });
  }

  show(c: ReportCall): void {
    this.opened = this.kind === 'calls' ? c.callNo : c.id;
  }

  private periodChanged(): void {
    this.apply();
    if (!this.invalid) {
      this.optionsSub?.unsubscribe();
      this.optionsSub = this.api.reportOptions(this.kind, this.filter.from, this.filter.to).subscribe({
        next: o => (this.options = o),
        error: () => undefined // the report itself shows the error
      });
    }
  }

  private empty(from: string, to: string): ReportFilter {
    return { from, to, api: '', clientId: '', status: '', source: '', number: '' };
  }
}
