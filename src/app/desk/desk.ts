import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Call, Outcome } from '../data/call';
import { CallService } from '../data/call.service';

/**
 * The agent's desk: log a call, work the callback queue, see today's numbers.
 * Everything on screen is derived from one live signal of calls.
 */
@Component({
  selector: 'app-desk',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './desk.html',
  styles: `
    .kpis { display: grid; gap: var(--s3); grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .kpi { padding: var(--s4); display: grid; gap: var(--s2); }
    .kpi b { font-size: 1.75rem; font-weight: 750; letter-spacing: -0.03em; }
    .call-row { display: flex; justify-content: space-between; align-items: center; gap: var(--s3); padding: var(--s3) var(--s4); border-bottom: 1px solid var(--bb-line); }
    .overdue { color: var(--bb-error); }
  `,
})
export class Desk {
  protected readonly svc = inject(CallService);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    guestName: ['', [Validators.required, Validators.maxLength(80)]],
    destination: ['', Validators.maxLength(80)],
    outcome: ['booked' as Outcome, Validators.required],
    callbackAt: [''],
    notes: ['', Validators.maxLength(500)],
  });

  // Derived state: recomputed only when the calls signal changes.
  protected readonly callbacks = computed(() =>
    this.svc.calls()
      .filter((c) => c.outcome === 'callback')
      .sort((a, b) => (a.callbackAt?.toMillis() ?? 0) - (b.callbackAt?.toMillis() ?? 0)),
  );
  protected readonly stats = computed(() => {
    const all = this.svc.calls();
    const booked = all.filter((c) => c.outcome === 'booked').length;
    return { total: all.length, booked, rate: all.length ? Math.round((booked / all.length) * 100) : 0 };
  });

  protected readonly isCallback = signal(false);

  constructor() {
    this.form.controls.outcome.valueChanges.subscribe((o) => this.isCallback.set(o === 'callback'));
  }

  async save() {
    const v = this.form.getRawValue();
    if (v.outcome === 'callback' && !v.callbackAt) {
      this.error.set('Pick a callback time.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      await this.svc.add({ ...v, callbackAt: v.callbackAt ? new Date(v.callbackAt) : null });
      this.form.reset({ outcome: 'booked' });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Save failed');
    } finally {
      this.saving.set(false);
    }
  }

  close(c: Call, outcome: Outcome) { return this.svc.setOutcome(c, outcome); }
  remove(c: Call) { return this.svc.remove(c); }
  overdue(c: Call) { return !!c.callbackAt && c.callbackAt.toMillis() < Date.now(); }
}
