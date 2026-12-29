import { Component, EventEmitter, Input, Output } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RbacApiService, errorMessage } from '../../../core/api/rbac-api.service';
import { ClientLimit } from '../../../core/api/rbac.models';
import { NotifyService } from '../../../shared/ui/notify.service';
import { capError } from './limits.util';

/** Shows one client's cap on one API and edits it in place. */
@Component({
  selector: 'app-client-cap',
  standalone: false,
  template: `
    <div class="cc" *ngIf="!editing">
      <span class="cc-value">{{ row.dailyLimit === null ? 'No cap' : (row.dailyLimit | number) }}</span>
      <span class="cc-tag" [class.own]="!row.usingDefault">{{ row.usingDefault ? 'Default' : 'Own cap' }}</span>
      <ng-container *ngIf="row.clientId !== 0">
        <button type="button" class="btn btn-ghost btn-sm" (click)="edit()" [attr.aria-label]="'Change the cap of ' + label">
          <app-icon name="edit" [size]="14"></app-icon> Change
        </button>
        <button type="button" class="btn btn-ghost btn-sm" *ngIf="!row.usingDefault" [disabled]="saving" (click)="useDefault()"
                [attr.aria-label]="'Use the default cap for ' + label">Use default</button>
      </ng-container>
    </div>
    <form class="cc" *ngIf="editing" (ngSubmit)="save()">
      <input class="input cc-input" type="number" name="cap" min="0" step="1" [(ngModel)]="value" placeholder="Calls a day"
             [attr.aria-label]="'Daily cap of ' + label" />
      <button type="submit" class="btn btn-primary btn-sm" [disabled]="value === null || !!error || saving">
        <span class="btn-spinner" *ngIf="saving"></span> Save
      </button>
      <button type="button" class="btn btn-ghost btn-sm" (click)="editing = false">Cancel</button>
      <div class="field-error cc-error" *ngIf="error">{{ error }}</div>
      <div class="field-hint cc-error" *ngIf="value === 0">0 blocks this client on this API.</div>
    </form>
  `,
  styles: [`
    .cc { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cc-value { font-weight: 600; font-variant-numeric: tabular-nums; }
    .cc-tag { font-size: 11.5px; padding: 2px 8px; border-radius: var(--radius-pill); background: var(--color-surface-alt); color: var(--color-text-muted); }
    .cc-tag.own { background: var(--color-primary-light); color: var(--color-primary); }
    .cc-input { width: 130px; height: 32px; }
    .cc-error { flex-basis: 100%; }
  `]
})
export class ClientCapComponent {
  @Input({ required: true }) row!: ClientLimit;
  @Input() label = '';
  @Output() changed = new EventEmitter<ClientLimit>();

  editing = false;
  saving = false;
  value: number | null = null;

  constructor(private api: RbacApiService, private notify: NotifyService) {}

  get error(): string {
    return capError(this.value);
  }

  edit(): void {
    this.value = this.row.dailyLimit;
    this.editing = true;
  }

  save(): void {
    if (this.value === null || this.error || this.saving) {
      return;
    }
    this.saving = true;
    this.api.setClientLimit(this.row.code, this.row.clientId, this.value).pipe(finalize(() => (this.saving = false))).subscribe({
      next: updated => {
        this.editing = false;
        this.notify.success('Client cap saved. It applies from the next call.');
        this.changed.emit(updated);
      },
      error: err => this.notify.error(errorMessage(err))
    });
  }

  useDefault(): void {
    this.saving = true;
    this.api.removeClientLimit(this.row.code, this.row.clientId).pipe(finalize(() => (this.saving = false))).subscribe({
      next: updated => {
        this.notify.success('The client now uses the default cap.');
        this.changed.emit(updated);
      },
      error: err => this.notify.error(errorMessage(err))
    });
  }
}
