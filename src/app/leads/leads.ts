import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import { BUSINESS_SEGMENTS, Lead, PRIORITIES, Priority, STAGES, Stage, blankLead, isoDay, stageLabel } from '../crm/crm';

/** Leads: field list (phone-first) or a stage board, with search, filter and quick add. */
@Component({
  selector: 'app-leads',
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe],
  template: `
    <div class="page">
      <header class="page-head">
        <div><h1>Leads</h1><p>Every business you're working, newest activity first.</p></div>
        <div class="toolbar">
          <div class="seg" role="group" aria-label="View">
            <button class="chip" [attr.aria-pressed]="view() === 'list'" (click)="view.set('list')">Field</button>
            <button class="chip" [attr.aria-pressed]="view() === 'board'" (click)="view.set('board')">Board</button>
          </div>
          <button class="btn btn-primary" (click)="adding.set(!adding())" [attr.aria-expanded]="adding()">Add lead</button>
        </div>
      </header>

      @if (adding()) {
        <form class="panel" [formGroup]="form" (ngSubmit)="add()" aria-label="New lead">
          <div class="panel-head"><h2>New lead</h2></div>
          <div class="panel-body grid-2">
            <label class="field"><span>Business name</span><input class="input" formControlName="name" placeholder="e.g. Harbor Lane Bakery" /></label>
            <label class="field"><span>City</span><input class="input" formControlName="city" /></label>
            <label class="field"><span>Type</span>
              <select class="select" formControlName="type">@for (s of segments; track s) { <option>{{ s }}</option> }</select></label>
            <label class="field"><span>Priority</span>
              <select class="select" formControlName="priority">@for (p of priorities; track p) { <option [value]="p">{{ p }}</option> }</select></label>
            <label class="field"><span>Contact</span><input class="input" formControlName="contact" /></label>
            <label class="field"><span>Phone</span><input class="input" type="tel" formControlName="phone" /></label>
            <label class="field"><span>Est. value ($)</span><input class="input" type="number" min="0" formControlName="value" /></label>
            <div class="toolbar end">
              <button class="btn" type="submit" [disabled]="form.invalid || saving()">Save lead</button>
              <button class="btn btn-ghost" type="button" (click)="adding.set(false)">Cancel</button>
            </div>
          </div>
        </form>
      }

      <div class="toolbar filters">
        <label class="field grow"><span class="sr-only">Search leads</span>
          <input class="input" type="search" placeholder="Search name, city, contact…" [value]="q()" (input)="q.set($any($event.target).value)" /></label>
        <label class="field"><span class="sr-only">Stage</span>
          <select class="select" [value]="stage()" (change)="stage.set($any($event.target).value)">
            <option value="">All stages</option>
            @for (s of stages; track s.key) { <option [value]="s.key">{{ s.label }}</option> }
          </select></label>
      </div>

      @if (store.leads() === undefined) {
        <div class="panel" aria-busy="true" aria-label="Loading leads">@for (i of [1, 2, 3, 4]; track i) { <div class="skeleton"></div> }</div>
      } @else if (store.leads()!.length === 0) {
        <div class="panel state">
          <h2>No leads yet</h2>
          <p>Add your first business, record a voice memo, or load the fictional sample book to look around.</p>
          <div class="toolbar"><button class="btn" (click)="sample()" [disabled]="saving()">Load sample data</button></div>
          @if (sampleNote()) { <p class="small muted" role="status">{{ sampleNote() }}</p> }
        </div>
      } @else if (view() === 'list') {
        <section class="panel" aria-label="Lead list">
          <ul class="rows">
            @for (l of filtered(); track l.id) {
              <li><a class="row-link lead-row" [routerLink]="['/leads', l.id]">
                <span class="name"><b>{{ l.name }}</b><span class="muted small">{{ l.type }} · {{ l.city || 'No city' }}</span></span>
                <span class="tag"><span class="dot" [class]="'dot dot-' + l.priority"></span>{{ l.priority }}</span>
                <span class="tag stage">{{ label(l.stage) }}</span>
                <span class="num value">{{ (l.quoteAmount ?? l.value) | currency: 'USD' : 'symbol' : '1.0-0' }}</span>
                <span class="small due" [class.late]="late(l)">{{ l.followUpDate ? 'Next ' + l.followUpDate : 'No follow-up' }}</span>
              </a></li>
            } @empty { <li class="state small">No leads match.</li> }
          </ul>
        </section>
      } @else {
        <section class="board" aria-label="Lead board">
          @for (col of board(); track col.key) {
            <div class="col panel">
              <div class="panel-head"><span class="label">{{ col.label }}</span><span class="num faint small">{{ col.items.length }}</span></div>
              <ul class="rows">
                @for (l of col.items; track l.id) {
                  <li><a class="row-link card" [routerLink]="['/leads', l.id]">
                    <b>{{ l.name }}</b>
                    <span class="muted small">{{ l.city }} · {{ (l.quoteAmount ?? l.value) | currency: 'USD' : 'symbol' : '1.0-0' }}</span>
                    <span class="tag"><span [class]="'dot dot-' + l.priority"></span>{{ l.priority }}</span>
                  </a></li>
                } @empty { <li class="faint small empty">Empty</li> }
              </ul>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .seg { display: flex; gap: 4px; }
    .filters { flex-wrap: nowrap; }
    .grow { flex: 1; }
    .end { align-self: end; }
    .lead-row { grid-template-columns: minmax(0, 2.4fr) 80px 110px 90px 140px; }
    .name { display: grid; min-width: 0; }
    .name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .value { text-align: right; }
    .due { color: var(--muted); text-align: right; }
    .due.late { color: var(--err); }
    .board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(200px, 1fr); gap: var(--s3); overflow-x: auto; padding-bottom: var(--s2); }
    .col { align-self: start; }
    .card { display: grid; gap: 4px; }
    .empty { padding: var(--s3) var(--s4); }
    @media (max-width: 760px) {
      .lead-row { grid-template-columns: 1fr auto; }
      .lead-row .stage { grid-column: 2; grid-row: 1; }
      .lead-row .tag:not(.stage), .lead-row .value { display: none; }
      .due { grid-column: 1 / -1; text-align: left; }
    }
  `,
})
export class Leads {
  protected readonly store = inject(CrmStore);
  private readonly router = inject(Router);
  protected readonly stages = STAGES;
  protected readonly segments = BUSINESS_SEGMENTS;
  protected readonly priorities = PRIORITIES;
  protected readonly label = stageLabel;
  protected readonly view = signal<'list' | 'board'>('list');
  protected readonly adding = signal(false);
  protected readonly saving = signal(false);
  protected readonly sampleNote = signal('');
  protected readonly q = signal('');
  protected readonly stage = signal<Stage | ''>('');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    city: [''], type: ['Other'], priority: ['warm' as Priority], contact: [''], phone: [''], value: [0, Validators.min(0)],
  });

  protected readonly filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    const st = this.stage();
    return (this.store.leads() ?? []).filter((l) =>
      (!st || l.stage === st) && (!q || `${l.name} ${l.city} ${l.contact} ${l.type}`.toLowerCase().includes(q)));
  });
  protected readonly board = computed(() => STAGES.map((s) => ({ ...s, items: this.filtered().filter((l) => l.stage === s.key) })));

  protected late(l: Lead) { return !!l.followUpDate && l.followUpDate < isoDay() && l.stage !== 'won' && l.stage !== 'lost'; }

  async add() {
    this.saving.set(true);
    try {
      const v = this.form.getRawValue();
      const id = await this.store.addLead({ ...blankLead(v.name.trim()), ...v, name: v.name.trim(), value: Number(v.value) || 0 });
      this.form.reset();
      this.adding.set(false);
      await this.router.navigate(['/leads', id]);
    } finally { this.saving.set(false); }
  }

  async sample() {
    this.saving.set(true);
    try {
      if (!(await this.store.loadSample())) this.sampleNote.set('The sample book was already loaded on this account.');
    } finally { this.saving.set(false); }
  }
}
