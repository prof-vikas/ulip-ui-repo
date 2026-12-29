import { Component, Input } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ClientLimit } from '../../../core/api/rbac.models';

/** One client's caps and usage across every API. */
@Component({
  selector: 'app-client-limits',
  standalone: false,
  template: `
    <div class="panel">
      <div class="panel-head">
        <label class="pick">
          <span class="field-label">Client</span>
          <select class="select" [ngModel]="clientId" (ngModelChange)="load($event)">
            <option [ngValue]="null" disabled>Choose a client</option>
            <option *ngFor="let c of clients" [ngValue]="c.clientId">{{ c.clientName || 'Client #' + c.clientId }}</option>
          </select>
        </label>
      </div>
      <app-empty-state *ngIf="clientsError" [error]="true" title="Couldn't load the clients" [text]="clientsError"></app-empty-state>
      <app-empty-state *ngIf="!clientsError && clientId === null" icon="building" title="Choose a client"
        text="See and change its cap on every API."></app-empty-state>
      <app-empty-state *ngIf="loading" [loading]="true"></app-empty-state>
      <app-empty-state *ngIf="!loading && error" [error]="true" title="Couldn't load this client's caps" [text]="error"></app-empty-state>
      <div class="table-wrap" *ngIf="!loading && !error && rows.length">
        <table class="table">
          <thead><tr><th>API</th><th>Used today</th><th class="num">Refused</th><th>Daily cap</th></tr></thead>
          <tbody>
            <tr *ngFor="let r of rows; trackBy: byCode">
              <td><div class="cell-main">{{ r.name }}</div><div class="cell-sub mono">{{ r.code }}</div></td>
              <td><app-usage-meter [used]="r.usedToday" [limit]="r.dailyLimit"></app-usage-meter></td>
              <td class="num">{{ r.refusedToday | number }}</td>
              <td><app-client-cap [row]="r" [label]="r.name" (changed)="replace($event)"></app-client-cap></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [`.pick { display: flex; align-items: center; gap: 10px; } .pick .select { width: min(340px, 60vw); }`]
})
export class ClientLimitsComponent {
  clients: ClientLimit[] = [];
  clientsError = '';
  clientId: number | null = null;
  rows: ClientLimit[] = [];
  loading = false;
  error = '';

  constructor(private api: RbacApiService) {}

  /** Any limit will do: its client list holds every client. */
  @Input() set listFrom(code: string | undefined) {
    if (!code || this.clients.length) {
      return;
    }
    this.api.limitClients(code).subscribe({
      next: list => (this.clients = list.filter(c => c.clientId !== 0)
        .sort((a, b) => (a.clientName ?? '').localeCompare(b.clientName ?? ''))),
      error: err => (this.clientsError = errorMessage(err))
    });
  }

  load(clientId: number): void {
    this.clientId = clientId;
    this.rows = [];
    this.error = '';
    this.loading = true;
    this.api.limitsOfClient(clientId).pipe(finalize(() => clientId === this.clientId && (this.loading = false))).subscribe({
      next: rows => clientId === this.clientId && (this.rows = rows),
      error: err => clientId === this.clientId && (this.error = errorMessage(err))
    });
  }

  replace(updated: ClientLimit): void {
    this.rows = this.rows.map(r => (r.code === updated.code ? updated : r));
  }

  byCode(_: number, r: ClientLimit): string {
    return r.code;
  }
}
