import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ReportCallDetail, ReportKind } from '../../../core/api/rbac.models';
import { readable } from './reports.util';

/** One logged call: the answer the client got and the real result of every provider call behind it. */
@Component({
  selector: 'app-call-drawer',
  standalone: false,
  template: `
    <app-dialog variant="drawer" [open]="true" [title]="view === 'calls' ? 'API call' : 'Surepass call'"
                [subtitle]="view === 'calls' ? 'Call no. ' + id : 'Log no. ' + id" width="760px" (close)="close.emit()">
      <app-empty-state *ngIf="loading" [loading]="true"></app-empty-state>
      <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load the call" [text]="error"></app-empty-state>
      <ng-container *ngIf="!loading && detail as d">
        <dl class="kv">
          <dt>{{ view === 'calls' ? 'Answer to the client' : 'Surepass status' }}</dt>
          <dd><app-call-status [success]="d.call.success" [code]="d.call.code"></app-call-status> {{ d.call.message }}</dd>
          <dt>API</dt><dd>{{ d.call.api || '—' }}</dd>
          <dt>Client</dt><dd>{{ d.call.client || '—' }}{{ d.call.user ? ' (' + d.call.user + ')' : '' }}</dd>
          <dt>Vehicle / licence</dt><dd>{{ d.call.number || '—' }}</dd>
          <dt>Answered from</dt><dd>{{ d.call.source || 'Not recorded' }}</dd>
          <dt>Time</dt><dd>{{ d.call.time | date: 'd MMM y, h:mm:ss a' }}{{ d.call.ms === null ? '' : ', took ' + (d.call.ms / 1000 | number: '1.1-2') + ' s' }}</dd>
        </dl>

        <ng-container *ngIf="view === 'calls'">
          <h3>Provider calls</h3>
          <p class="muted none" *ngIf="!d.providerCalls.length">No provider was called for this request.</p>
          <details class="prov" *ngFor="let p of d.providerCalls">
            <summary>
              <app-call-status [success]="p.success" [code]="p.code"></app-call-status>
              <strong>{{ p.provider }} {{ p.api }}</strong>
              <span class="muted">{{ p.source === 'cache' ? 'from cache' : p.ms === null ? '' : (p.ms / 1000 | number: '1.1-2') + ' s' }}</span>
              <span class="muted msg">{{ p.message }}</span>
            </summary>
            <h4>Request</h4><pre>{{ text(p.request) || 'Not recorded' }}</pre>
            <h4>Answer</h4><pre>{{ text(p.response) || 'Not recorded' }}</pre>
          </details>
          <ng-container *ngIf="d.steps.length">
            <h3>Sources tried</h3>
            <div class="table-wrap"><table class="table">
              <thead><tr><th>Source</th><th>Result</th><th>Reason</th><th class="num">Time</th></tr></thead>
              <tbody><tr *ngFor="let s of d.steps">
                <td>{{ s.source }}</td><td>{{ s.outcome }}</td><td class="wrap">{{ s.reason || '—' }}</td>
                <td class="num">{{ s.ms === null ? '—' : (s.ms | number) + ' ms' }}</td>
              </tr></tbody>
            </table></div>
          </ng-container>
        </ng-container>

        <h3>Request</h3><pre>{{ text(d.request) || 'Not recorded' }}</pre>
        <h3>{{ view === 'calls' ? 'Answer sent to the client' : 'Answer from Surepass' }}</h3><pre>{{ text(d.response) || 'Not recorded' }}</pre>
      </ng-container>
      <div dialog-footer>
        <button type="button" class="btn" *ngIf="view === 'surepass' && detail?.call?.callNo as no" (click)="load('calls', no)">Open the client call</button>
        <button type="button" class="btn btn-ghost" (click)="close.emit()">Close</button>
      </div>
    </app-dialog>
  `,
  styles: [`
    h3 { font-size: 14px; font-weight: 700; margin: 22px 0 8px; color: var(--color-text); }
    h4 { font-size: 12.5px; font-weight: 600; margin: 12px 0 6px; color: var(--color-text-muted); }
    .none { font-size: 13.5px; margin: 0; }
    pre { margin: 0; padding: 12px; max-height: 320px; overflow: auto; font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere;
          background: var(--color-surface-alt); color: var(--color-text); border-radius: var(--radius-sm); }
    .prov { border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 10px 12px; margin-bottom: 8px; font-size: 13.5px; }
    .prov summary { cursor: pointer; }
    .prov summary > * { margin-right: 8px; }
    .msg { overflow-wrap: anywhere; }
    .wrap { overflow-wrap: anywhere; }
  `]
})
export class CallDrawerComponent implements OnInit {
  @Input({ required: true }) kind!: ReportKind;
  @Input({ required: true }) callId!: number;
  @Output() close = new EventEmitter<void>();

  readonly text = readable;
  view: ReportKind = 'calls';
  id = 0;
  detail: ReportCallDetail | null = null;
  loading = false;
  error = '';

  constructor(private api: RbacApiService) {}

  ngOnInit(): void {
    this.load(this.kind, this.callId);
  }

  load(kind: ReportKind, id: number): void {
    this.view = kind;
    this.id = id;
    this.detail = null;
    this.error = '';
    this.loading = true;
    this.api.reportCall(kind, id).pipe(finalize(() => (this.loading = false))).subscribe({
      next: d => (this.detail = d),
      error: err => (this.error = errorMessage(err))
    });
  }
}
