import { Component, Input } from '@angular/core';

/** A call's real status code; a missing code is shown as such, never as a success. */
@Component({
  selector: 'app-call-status',
  standalone: false,
  template: `<app-status-badge [value]="success === null ? '' : success ? 'SUCCESS' : 'REJECTED'" [label]="label"></app-status-badge>`
})
export class CallStatusComponent {
  @Input() success: boolean | null = null;
  @Input() code: string | null = null;

  get label(): string {
    if (this.success === null) {
      return 'Not recorded';
    }
    // Surepass logs 0 when it did not answer at all
    const code = this.code === '0' ? 'No answer' : this.code;
    return `${code ?? 'No code'} ${this.success ? 'Success' : 'Failed'}`;
  }
}
