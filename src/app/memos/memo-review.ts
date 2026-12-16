import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import {
  Extraction, MEMO_STATUS, REVIEW_ROWS, ReviewKey, VISIT_STATUSES, VisitStatus, matchLead, planApply, rawExtraction,
} from '../crm/crm';

/**
 * "Process Transcript": review what the server pulled out of a memo, accept or edit
 * each field, pick the lead, then save. Nothing touches the lead until the rep confirms.
 */
@Component({
  selector: 'app-memo-review',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="page">
      <a routerLink="/memos" class="btn btn-sm btn-ghost back">← Voice memos</a>
      @if (store.memos() === undefined) {
        <div class="panel" aria-busy="true"><div class="skeleton"></div><div class="skeleton"></div></div>
      } @else if (!memo()) {
        <div class="panel state"><h2>Memo not found</h2><a class="btn" routerLink="/memos">Back to memos</a></div>
      } @else {
        @let m = memo()!;
        <header class="page-head">
          <div><h1>{{ m.status === 'transcribed' ? 'Review voice memo' : 'Process Transcript' }}</h1>
            <p>{{ m.recordedAt | date: 'EEE MMM d, h:mm a' }}@if (m.lat !== null) { · {{ m.lat!.toFixed(4) }}, {{ m.lng!.toFixed(4) }} }</p></div>
          <span class="tag"><span class="dot" [class.dot-hot]="m.status === 'transcribed'" [class.dot-ok]="m.status === 'applied'" [class.dot-err]="m.status === 'error'"></span>{{ statusText() }}</span>
        </header>

        @if (m.status === 'uploaded' || m.status === 'transcribing') {
          <div class="panel state" aria-busy="true" role="status">
            <div class="spinner" aria-hidden="true"></div>
            <h2>{{ m.status === 'uploaded' ? 'Queued for transcription' : 'Transcribing…' }}</h2>
            <p>This page updates by itself. Short memos take a few seconds.</p>
          </div>
        } @else if (m.status === 'applied') {
          <div class="panel state"><h2>Saved to CRM</h2>
            @if (m.leadId) { <a class="btn" [routerLink]="['/leads', m.leadId]">Open the lead</a> }</div>
        } @else {
          @if (m.status === 'error') {
            <p class="alert" role="alert">Couldn't transcribe: {{ m.error }}. Paste or type the notes below and save them with Skip AI.</p>
          }
          <section class="panel" aria-labelledby="tr-h">
            <div class="panel-head"><h2 id="tr-h">Transcript</h2><span class="small faint">{{ m.sttEngine || '' }}</span></div>
            <div class="panel-body">
              <label class="field"><span class="sr-only">Transcript</span>
                <textarea class="textarea" rows="4" placeholder="Paste transcript here…" [value]="transcript()" (input)="transcript.set($any($event.target).value)"></textarea></label>
            </div>
          </section>

          @if (x(); as ex) {
            <section class="panel" aria-labelledby="ex-h">
              <div class="panel-head"><h2 id="ex-h">{{ ex.business.name || 'Unknown business' }}@if (ex.business.city) { · {{ ex.business.city }} }</h2>
                <span class="small faint">{{ m.extractEngine }}</span></div>
              <div class="panel-body">
                @if (ex.summary) { <p>{{ ex.summary }}</p> }
                <div class="grid-2">
                  <div><span class="label">Problems noted</span>
                    <ul class="bul">@for (p of ex.fields.problems; track p) { <li>{{ p }}</li> } @empty { <li class="faint">None</li> }</ul></div>
                  <div><span class="label">Fixes offered</span>
                    <ul class="bul">@for (f of ex.fields.fixes; track f) { <li>{{ f }}</li> } @empty { <li class="faint">None</li> }</ul></div>
                </div>
              </div>
            </section>

            <section class="panel" aria-labelledby="rv-h">
              <div class="panel-head"><h2 id="rv-h">Review before saving</h2><span class="small faint">Untick anything wrong. Edit inline.</span></div>
              <div class="panel-body">
                <div class="grid-2">
                  <label class="field"><span>Save to lead</span>
                    <select class="select" (change)="leadPick.set($any($event.target).value)">
                      <option value="new" [selected]="leadChoice() === 'new'">New lead: {{ ex.business.name || 'Untitled lead' }}</option>
                      @for (l of store.leads() ?? []; track l.id) { <option [value]="l.id" [selected]="leadChoice() === l.id">{{ l.name }}</option> }
                    </select></label>
                  <label class="field"><span>Visit outcome</span>
                    <select class="select" (change)="visit.set($any($event.target).value)">
                      <option value="" [selected]="visit() === ''">Not set</option>
                      @for (v of statuses; track v.key) { <option [value]="v.key" [selected]="visit() === v.key">{{ v.label }}</option> }
                    </select></label>
                </div>
                <ul class="review">
                  @for (r of rows; track r.key) {
                    <li [class.off]="!accepted().has(r.key)">
                      <label class="check"><input type="checkbox" [checked]="accepted().has(r.key)" (change)="toggle(r.key)" [attr.aria-label]="'Accept ' + r.label" /><span class="label">{{ r.label }}</span></label>
                      @if (r.key === 'summary') {
                        <textarea class="textarea" rows="3" [value]="val(r.key)" (input)="edit(r.key, $any($event.target).value)" [attr.aria-label]="r.label"></textarea>
                      } @else {
                        <input class="input" [type]="r.key === 'followUpDate' ? 'date' : 'text'" [value]="val(r.key)" (input)="edit(r.key, $any($event.target).value)" [attr.aria-label]="r.label" />
                      }
                      @if (ex.unsure.includes(r.key)) { <span class="unsure">Unsure</span> }
                    </li>
                  }
                </ul>
              </div>
            </section>
          }
          @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
          <div class="toolbar actions">
            @if (x()) { <button class="btn btn-primary" (click)="save()" [disabled]="busy()">Save to CRM</button> }
            <button class="btn" (click)="skipAi()" [disabled]="busy() || !transcript().trim()">Skip AI</button>
            <button class="btn btn-ghost" (click)="dismiss()" [disabled]="busy()">Dismiss</button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    .back { justify-self: start; padding-left: 0; }
    .bul { margin: var(--s2) 0 0; padding-left: 1.1em; display: grid; gap: 2px; }
    .review { list-style: none; margin: 0; padding: 0; display: grid; }
    .review li { display: grid; grid-template-columns: 170px minmax(0, 1fr) 84px; gap: var(--s3); align-items: center; padding: var(--s2) 0; border-bottom: 2px solid var(--rule); }
    .review li.off .input, .review li.off .textarea { color: var(--faint); background: var(--wash); border-style: dashed; }
    .actions { position: sticky; bottom: 0; padding: var(--s3) 0; background: var(--paper); }
    .spinner { width: 28px; height: 28px; border: 3px solid var(--rule); border-top-color: var(--pink); border-radius: var(--pill); animation: spin 0.9s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 640px) { .review li { grid-template-columns: 1fr auto; } .review li > :nth-child(2) { grid-column: 1 / -1; grid-row: 2; } .actions { bottom: 64px; } }
  `,
})
export class MemoReview {
  readonly id = input.required<string>();
  protected readonly store = inject(CrmStore);
  private readonly router = inject(Router);
  protected readonly rows = REVIEW_ROWS;
  protected readonly statuses = VISIT_STATUSES;
  protected readonly memo = computed(() => (this.store.memos() ?? []).find((m) => m.id === this.id()));
  protected readonly statusText = computed(() => { const m = this.memo(); return m ? MEMO_STATUS[m.status] : ''; });

  protected readonly transcript = signal('');
  protected readonly x = signal<Extraction | null>(null);
  protected readonly accepted = signal<Set<ReviewKey>>(new Set());
  /** The rep's explicit pick; until then, the lead whose name matches the memo (or a new one). */
  protected readonly leadPick = signal<string | null>(null);
  protected readonly leadChoice = computed(() =>
    this.leadPick() ?? matchLead(this.store.leads() ?? [], this.x()?.business.name ?? '')?.id ?? 'new');
  protected readonly visit = signal<VisitStatus | ''>('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private loadedFor = '';

  constructor() {
    // Seed the review state once per memo, when its transcript arrives.
    effect(() => {
      const m = this.memo();
      if (!m || this.loadedFor === `${m.id}:${m.status}` || (m.status !== 'transcribed' && m.status !== 'error')) return;
      this.loadedFor = `${m.id}:${m.status}`;
      this.transcript.set(m.transcript ?? '');
      const ex = m.extraction ? structuredClone(m.extraction) : null;
      this.x.set(ex);
      if (ex) {
        // Accept every non-blank field, except ones the extractor flagged as unsure.
        this.accepted.set(new Set(REVIEW_ROWS.map((r) => r.key).filter((k) => this.read(ex, k) && !ex.unsure.includes(k))));
        this.visit.set(ex.proposedStatus || 'come_back');
      }
    });
  }

  private read(ex: Extraction, k: ReviewKey): string { return k === 'summary' ? ex.summary : (ex.fields[k] as string); }
  protected val(k: ReviewKey) { const ex = this.x(); return ex ? this.read(ex, k) : ''; }
  protected edit(k: ReviewKey, v: string) {
    this.x.update((ex) => {
      if (!ex) return ex;
      const next = structuredClone(ex);
      if (k === 'summary') next.summary = v; else (next.fields as Record<string, unknown>)[k] = v;
      return next;
    });
    if (v.trim()) this.accepted.update((s) => new Set(s).add(k));
  }
  protected toggle(k: ReviewKey) {
    this.accepted.update((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  }

  async save() { const ex = this.x(); if (ex) await this.apply(ex, this.accepted(), this.visit()); }

  /** Skip AI: keep only the transcript as the visit note. */
  async skipAi() { await this.apply(rawExtraction(this.transcript()), new Set<ReviewKey>(['summary']), ''); }

  private async apply(ex: Extraction, accepted: ReadonlySet<ReviewKey>, visit: VisitStatus | '') {
    const m = this.memo();
    if (!m) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const choice = this.leadChoice();
      const lead = choice === 'new' ? null : this.store.lead(choice) ?? null;
      const plan = planApply(lead, ex, accepted, visit, new Date(), this.transcript());
      const leadId = await this.store.applyMemo(m, lead?.id ?? null, plan);
      await this.router.navigate(['/leads', leadId]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Save failed');
    } finally { this.busy.set(false); }
  }

  async dismiss() {
    const m = this.memo();
    if (!m) return;
    await this.store.dismissMemo(m);
    await this.router.navigateByUrl('/memos');
  }
}
