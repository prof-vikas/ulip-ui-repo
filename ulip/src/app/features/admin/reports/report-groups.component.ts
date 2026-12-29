import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ReportGroup } from '../../../core/api/rbac.models';
import { successRate } from './reports.util';

/** One breakdown (by API, client, source or code) as a table with bars; a row filters the whole report. */
@Component({
  selector: 'app-report-groups',
  standalone: false,
  template: `
    <div class="panel">
      <div class="panel-head"><h2 class="panel-title">{{ title }}</h2></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>{{ column }}</th><th class="num">Calls</th><th class="bar-col"></th><th class="num">Success</th><th class="num">Avg time</th></tr></thead>
          <tbody>
            <tr *ngFor="let g of shown" class="row" [class.sel]="g.key === selected" (click)="pick.emit(g.key)">
              <td><button type="button" class="link" [attr.aria-pressed]="g.key === selected" (click)="pick.emit(g.key); $event.stopPropagation()">{{ g.key === 'none' ? 'Not recorded' : g.name }}</button></td>
              <td class="num">{{ g.total | number }}</td>
              <td class="bar-col" aria-hidden="true"><span class="bar" [style.width.%]="(g.total / max) * 100"></span></td>
              <td class="num">{{ rate(g) }}</td>
              <td class="num">{{ g.avgMs === null ? '—' : (g.avgMs / 1000 | number: '1.1-1') + ' s' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <button type="button" class="btn btn-ghost btn-sm more" *ngIf="groups.length > 8" (click)="all = !all">
        {{ all ? 'Show fewer' : 'Show all ' + groups.length }}</button>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; --bar: #257de0; }
    :host-context([data-theme='dark']) { --bar: #338ced; }
    .panel-title { margin: 0; }
    .table th, .table td { padding: 9px 10px; }
    .table th:first-child, .table td:first-child { padding-left: 20px; }
    .table th { white-space: nowrap; }
    .row { cursor: pointer; }
    .row.sel { background: var(--color-primary-light); }
    .link { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--color-text); cursor: pointer; text-align: left; white-space: nowrap; }
    .bar-col { width: 30%; min-width: 50px; }
    .bar { display: block; height: 8px; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--bar); }
    .more { margin: 8px 12px; }
  `]
})
export class ReportGroupsComponent {
  @Input() title = '';
  @Input() column = '';
  @Input() groups: ReportGroup[] = [];
  @Input() selected: string | number | null | undefined = '';
  @Output() pick = new EventEmitter<string>();

  all = false;

  get shown(): ReportGroup[] {
    return this.all ? this.groups : this.groups.slice(0, 8);
  }

  get max(): number {
    return this.groups.reduce((m, g) => Math.max(m, g.total), 1);
  }

  rate(g: ReportGroup): string {
    const r = successRate(g.success, g.failed);
    return r === null ? '—' : `${r.toFixed(1)}%`;
  }
}
