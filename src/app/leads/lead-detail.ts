import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import { BUSINESS_SEGMENTS, PRIORITIES, Priority, STAGES, Stage, byText, followUpLabel, isoDay } from '../crm/crm';
import { OutcomeSheet } from './outcome-sheet';

/** One lead: details, stage, fixes, follow-ups and the activity log. */
@Component({
  selector: 'app-lead-detail',
  imports: [RouterLink, ReactiveFormsModule, DatePipe, CurrencyPipe, OutcomeSheet],
  template: `
    <div class="page">
      <a routerLink="/leads" class="btn btn-sm btn-ghost back">← All leads</a>
      @if (store.leads() === undefined) {
        <div class="panel" aria-busy="true"><div class="skeleton"></div><div class="skeleton"></div></div>
      } @else if (!lead()) {
        <div class="panel state"><h2>Lead not found</h2><p>It may have been deleted.</p><a class="btn" routerLink="/leads">Back to leads</a></div>
      } @else {
        @let l = lead()!;
        <header class="page-head">
          <div>
            <h1>{{ l.name }}</h1>
            <p>{{ l.type }} · {{ l.city || 'No city' }} · {{ (l.quoteAmount ?? l.value) | currency: 'USD' : 'symbol' : '1.0-0' }}</p>
          </div>
          <div class="toolbar">
            <button class="btn btn-primary" (click)="sheet().open(l, 'visit')">Log outcome</button>
          </div>
        </header>

        <section class="panel stages" aria-label="Stage">
          <ol>
            @for (s of stages; track s.key; let i = $index) {
              <li><button class="step" [attr.aria-current]="l.stage === s.key ? 'step' : null" (click)="setStage(s.key)">
                <span class="node" aria-hidden="true"></span><span>{{ s.label }}</span></button></li>
            }
          </ol>
        </section>

        <div class="cols">
          <form class="panel" [formGroup]="form" (ngSubmit)="save()" aria-label="Lead details">
            <div class="panel-head"><h2>Details</h2>
              @if (savedAt()) { <span class="small faint" role="status">Saved {{ savedAt() | date: 'h:mm:ss a' }}</span> }</div>
            <div class="panel-body grid-2">
              <label class="field"><span>Business name</span><input class="input" formControlName="name" /></label>
              <label class="field"><span>Contact</span><input class="input" formControlName="contact" /></label>
              <label class="field"><span>Phone</span><input class="input" type="tel" formControlName="phone" /></label>
              <label class="field"><span>Email</span><input class="input" type="email" formControlName="email" /></label>
              <label class="field"><span>Address</span><input class="input" formControlName="address" /></label>
              <label class="field"><span>City</span><input class="input" formControlName="city" /></label>
              <label class="field"><span>Website</span><input class="input" formControlName="website" /></label>
              <label class="field"><span>Type</span>
                <select class="select" formControlName="type">@for (s of segments; track s) { <option>{{ s }}</option> }</select></label>
              <label class="field"><span>Priority</span>
                <select class="select" formControlName="priority">@for (p of priorities; track p) { <option [value]="p">{{ p }}</option> }</select></label>
              <label class="field"><span>Est. value ($)</span><input class="input" type="number" min="0" formControlName="value" /></label>
              <label class="field"><span>Quote ($)</span><input class="input" type="number" min="0" formControlName="quoteAmount" /></label>
              <label class="field"><span>Next follow-up</span><input class="input" type="date" formControlName="followUpDate" /></label>
              <label class="field wide"><span>Notes</span><textarea class="textarea" rows="5" formControlName="notes"></textarea></label>
              <div class="toolbar wide">
                <button class="btn" type="submit" [disabled]="form.invalid || form.pristine">Save changes</button>
                <button class="btn btn-ghost btn-danger" type="button" (click)="remove()">Delete lead</button>
              </div>
            </div>
          </form>

          <div class="side">
            <section class="panel" aria-labelledby="fx-h">
              <div class="panel-head"><h2 id="fx-h">Fixes given</h2><span class="small faint num">{{ l.fixes.length }}/3</span></div>
              <div class="panel-body">
                <ul class="plain">
                  @for (f of l.fixes; track f) {
                    <li><span>{{ f }}</span><button class="btn btn-sm btn-ghost" (click)="removeFix(f)" [attr.aria-label]="'Remove fix ' + f">Remove</button></li>
                  } @empty { <li class="faint small">None yet.</li> }
                </ul>
                @if (l.fixes.length < 3) {
                  <form class="toolbar" (submit)="$event.preventDefault(); addFix(fix.value); fix.value = ''">
                    <label class="grow"><span class="sr-only">New fix</span><input #fix class="input" placeholder="e.g. add online booking" /></label>
                    <button class="btn btn-sm" type="submit">Add</button>
                  </form>
                }
              </div>
            </section>

            <section class="panel" aria-labelledby="fu-h">
              <div class="panel-head"><h2 id="fu-h">Follow-ups</h2></div>
              <ul class="rows">
                @for (f of followUps(); track f.id) {
                  <li class="fu" [class.done]="f.completed">
                    <span class="num small" [class.late]="!f.completed && f.date < today">{{ f.date }}</span>
                    <span>{{ fuLabel(f.type) }}@if (f.note) { <span class="muted small"> · {{ f.note }}</span> }</span>
                    @if (!f.completed) { <button class="btn btn-sm" (click)="sheet().open(l, f.type, f.id)">Done</button> }
                    @else { <span class="tag">done</span> }
                  </li>
                } @empty { <li class="state small">Nothing scheduled.</li> }
              </ul>
            </section>

            <section class="panel" aria-labelledby="act-h">
              <div class="panel-head"><h2 id="act-h">Activity</h2></div>
              <ol class="timeline">
                @for (a of activities(); track $index) {
                  <li><span class="faint small num">{{ a.at | date: 'MMM d, h:mm a' }}</span><span>{{ a.text }}</span></li>
                } @empty { <li class="faint small">No activity yet.</li> }
              </ol>
            </section>
          </div>
        </div>
      }
    </div>
    <app-outcome-sheet />
  `,
  styles: `
    .back { justify-self: start; padding-left: 0; }
    .stages ol { list-style: none; margin: 0; padding: var(--s3) var(--s4); display: flex; gap: var(--s2); overflow-x: auto; }
    .step { display: inline-flex; align-items: center; gap: var(--s2); min-height: 36px; padding: 0 var(--s3); white-space: nowrap;
      background: none; border: 2px solid transparent; border-radius: var(--pill); color: var(--muted); font: 600 var(--t-small) var(--sans); cursor: pointer; }
    .step:hover { color: var(--ink); border-color: var(--ink); }
    .node { width: 10px; height: 10px; border: 2px solid var(--ink); border-radius: var(--pill); }
    .step[aria-current="step"] { color: var(--paper); background: var(--ink); border-color: var(--ink); }
    .step[aria-current="step"] .node { background: var(--pink); border-color: var(--paper); }
    .cols { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--s4); align-items: start; }
    .side { display: grid; gap: var(--s4); }
    .wide { grid-column: 1 / -1; }
    .grow { flex: 1; }
    .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s2); }
    .plain li { display: flex; justify-content: space-between; align-items: center; gap: var(--s2); }
    .fu { display: grid; grid-template-columns: 96px 1fr auto; gap: var(--s3); align-items: center; padding: var(--s3) var(--s4); border-bottom: 2px solid var(--rule); }
    .fu.done { opacity: 0.65; }
    .late { color: var(--err); }
    .timeline { list-style: none; margin: 0; padding: var(--s4); display: grid; gap: var(--s3); }
    .timeline li { display: grid; gap: 2px; padding-left: var(--s3); border-left: 3px solid var(--pink); }
    @media (max-width: 960px) { .cols { grid-template-columns: 1fr; } }
  `,
})
export class LeadDetail {
  readonly id = input.required<string>();
  protected readonly store = inject(CrmStore);
  private readonly router = inject(Router);
  protected readonly sheet = viewChild.required(OutcomeSheet);
  protected readonly stages = STAGES;
  protected readonly segments = BUSINESS_SEGMENTS;
  protected readonly priorities = PRIORITIES;
  protected readonly fuLabel = followUpLabel;
  protected readonly today = isoDay();
  protected readonly savedAt = signal<Date | null>(null);

  protected readonly lead = computed(() => this.store.lead(this.id()));
  protected readonly followUps = computed(() =>
    (this.store.followUps() ?? []).filter((f) => f.leadId === this.id()).sort((a, b) => Number(a.completed) - Number(b.completed) || byText(a.date, b.date)));
  protected readonly activities = computed(() => [...(this.lead()?.activities ?? [])].reverse());

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]], contact: [''], phone: [''], email: [''], address: [''],
    city: [''], website: [''], type: ['Other'], priority: ['warm' as Priority], value: [0], quoteAmount: [null as number | null],
    followUpDate: [''], notes: ['', Validators.maxLength(5000)],
  });

  constructor() {
    // Refill the form from live data, unless the rep is mid-edit.
    effect(() => {
      const l = this.lead();
      if (l && this.form.pristine) {
        this.form.reset({ ...l, followUpDate: l.followUpDate ?? '', quoteAmount: l.quoteAmount }, { emitEvent: false });
      }
    });
  }

  async save() {
    const v = this.form.getRawValue();
    await this.store.updateLead(this.id(), {
      ...v, name: v.name.trim(), value: Number(v.value) || 0,
      quoteAmount: v.quoteAmount === null || (v.quoteAmount as unknown) === '' ? null : Number(v.quoteAmount),
      followUpDate: v.followUpDate || null,
    });
    this.form.markAsPristine();
    this.savedAt.set(new Date());
  }

  setStage(s: Stage) {
    const l = this.lead();
    if (!l || l.stage === s) return;
    const label = STAGES.find((x) => x.key === s)!.label;
    return this.store.updateLead(l.id, { stage: s, activities: [...l.activities, { at: new Date().toISOString(), kind: 'stage', text: `Stage set to ${label}` }] });
  }
  addFix(text: string) {
    const l = this.lead();
    const t = text.trim();
    if (!l || !t || l.fixes.length >= 3 || l.fixes.includes(t)) return;
    return this.store.updateLead(l.id, { fixes: [...l.fixes, t], stage: l.stage === 'new' || l.stage === 'visited' ? 'fixes' : l.stage });
  }
  removeFix(f: string) {
    const l = this.lead();
    if (l) return this.store.updateLead(l.id, { fixes: l.fixes.filter((x) => x !== f) });
    return;
  }
  async remove() {
    const l = this.lead();
    if (!l || !confirm(`Delete ${l.name}? This can't be undone.`)) return;
    await this.store.deleteLead(l.id);
    await this.router.navigateByUrl('/leads');
  }
}
