import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { CrmStore } from '../crm/crm.store';
import { FOLLOW_UP_TYPES, FollowUpType, Lead, OUTCOME_CHIPS, addDays, isoDay } from '../crm/crm';

/** "How did it go?" sheet: pick a chip, add a note, optionally book the next follow-up. */
@Component({
  selector: 'app-outcome-sheet',
  template: `
    <dialog #dlg class="sheet" aria-labelledby="oc-h" (close)="reset()">
      @if (lead(); as l) {
        <form method="dialog" class="body" (submit)="$event.preventDefault(); save()">
          <div class="head">
            <h2 id="oc-h">How did it go?</h2>
            <span class="muted small">{{ l.name }}</span>
          </div>
          <label class="field"><span>Contact type</span>
            <select class="select" (change)="setType($any($event.target).value)">
              @for (t of types; track t.key) { <option [value]="t.key" [selected]="type() === t.key">{{ t.label }}</option> }
            </select>
          </label>
          @if (chips().length) {
            <div class="chips" role="group" aria-label="Outcome">
              @for (c of chips(); track c) {
                <button type="button" class="chip" [attr.aria-pressed]="chip() === c" (click)="chip.set(chip() === c ? '' : c)">{{ c }}</button>
              }
            </div>
          }
          <label class="field"><span class="sr-only">Note</span>
            <textarea class="textarea" rows="3" placeholder="Add a note… (optional)" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
          </label>
          <fieldset class="next">
            <legend class="label">Next follow-up</legend>
            <div class="grid-2">
              <label class="field"><span>Type</span>
                <select class="select" (change)="nextType.set($any($event.target).value)">
                  <option value="" [selected]="nextType() === ''">None</option>
                  @for (t of types; track t.key) { <option [value]="t.key" [selected]="nextType() === t.key">{{ t.label }}</option> }
                </select></label>
              <label class="field"><span>Date</span>
                <input class="input" type="date" [value]="nextDate()" (input)="nextDate.set($any($event.target).value)" [disabled]="!nextType()" /></label>
            </div>
          </fieldset>
          @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
          <div class="toolbar">
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save &amp; Close</button>
            <button class="btn btn-ghost" type="button" (click)="close()">Skip</button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    .body { display: grid; gap: var(--s4); padding: var(--s5); }
    .head { display: grid; gap: 2px; }
    .next { border: 2px dashed var(--ink); border-radius: var(--r1); padding: var(--s3) var(--s4) var(--s4); margin: 0; display: grid; gap: var(--s3); }
    .next legend { padding: 0 var(--s1); }
  `,
})
export class OutcomeSheet {
  private readonly store = inject(CrmStore);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly types = FOLLOW_UP_TYPES;
  protected readonly lead = signal<Lead | null>(null);
  protected readonly type = signal<FollowUpType>('visit');
  protected readonly chip = signal('');
  protected readonly note = signal('');
  protected readonly nextType = signal<FollowUpType | ''>('');
  protected readonly nextDate = signal(addDays(isoDay(), 2));
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private followUpId: string | undefined;
  protected readonly chips = computed(() => OUTCOME_CHIPS[this.type()] ?? []);

  open(lead: Lead, type: FollowUpType = 'visit', followUpId?: string) {
    this.lead.set(lead);
    this.type.set(type);
    this.followUpId = followUpId;
    this.dlg().nativeElement.showModal();
  }
  close() { this.dlg().nativeElement.close(); }
  protected setType(t: FollowUpType) { this.type.set(t); this.chip.set(''); }

  protected reset() {
    this.chip.set(''); this.note.set(''); this.nextType.set(''); this.error.set('');
    this.nextDate.set(addDays(isoDay(), 2));
  }

  protected async save() {
    const l = this.lead();
    if (!l) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const nt = this.nextType();
      await this.store.logOutcome(l, {
        type: this.type(), chip: this.chip(), note: this.note(), followUpId: this.followUpId,
        next: nt && this.nextDate() ? { type: nt, date: this.nextDate() } : undefined,
      });
      this.close();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Save failed');
    } finally { this.busy.set(false); }
  }
}
