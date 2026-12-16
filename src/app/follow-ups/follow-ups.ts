import { Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import { FollowUp, followUpLabel, groupFollowUps, isoDay } from '../crm/crm';
import { OutcomeSheet } from '../leads/outcome-sheet';

/** The follow-up queue: Overdue, Today, Upcoming. "Done" opens the outcome sheet. */
@Component({
  selector: 'app-follow-ups',
  imports: [RouterLink, OutcomeSheet],
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Follow-ups</h1><p>What's due, oldest first. Mark one done to log how it went.</p></div></header>
      @if (store.followUps() === undefined) {
        <div class="panel" aria-busy="true"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
      } @else if (total() === 0) {
        <div class="panel state"><h2>You're all caught up</h2><p>No open follow-ups. Book one from a lead's outcome sheet.</p><a class="btn" routerLink="/leads">Go to leads</a></div>
      } @else {
        @for (g of sections(); track g.key) {
          @if (g.items.length) {
            <section class="panel" [attr.aria-labelledby]="'g-' + g.key">
              <div class="panel-head"><h2 [id]="'g-' + g.key">{{ g.title }}</h2><span class="tag"><span class="dot" [class.dot-err]="g.key === 'overdue'" [class.dot-hot]="g.key === 'today'"></span>{{ g.items.length }}</span></div>
              <ul class="rows">
                @for (f of g.items; track f.id) {
                  <li class="fu">
                    <span class="num small" [class.late]="g.key === 'overdue'">{{ f.date }}</span>
                    <span class="what"><a [routerLink]="['/leads', f.leadId]"><b>{{ f.leadName }}</b></a>
                      <span class="muted small">{{ label(f.type) }}@if (f.note) { · {{ f.note }} }</span></span>
                    <button class="btn btn-sm" (click)="done(f)" [attr.aria-label]="'Mark done: ' + f.leadName">Done</button>
                  </li>
                }
              </ul>
            </section>
          }
        }
      }
    </div>
    <app-outcome-sheet />
  `,
  styles: `
    .fu { display: grid; grid-template-columns: 100px 1fr auto; gap: var(--s3); align-items: center; padding: var(--s3) var(--s4); border-bottom: 2px solid var(--rule); }
    .what { display: grid; min-width: 0; }
    .what a { text-decoration: none; }
    .what a:hover { text-decoration: underline wavy var(--pink) 2px; text-underline-offset: 4px; }
    .late { color: var(--err); }
    @media (max-width: 560px) { .fu { grid-template-columns: 1fr auto; } .fu > .num { grid-column: 1 / -1; } }
  `,
})
export class FollowUps {
  protected readonly store = inject(CrmStore);
  private readonly sheet = viewChild.required(OutcomeSheet);
  protected readonly label = followUpLabel;
  private readonly groups = computed(() => groupFollowUps(this.store.followUps() ?? [], isoDay()));
  protected readonly total = computed(() => { const g = this.groups(); return g.overdue.length + g.today.length + g.upcoming.length; });
  protected readonly sections = computed(() => [
    { key: 'overdue', title: 'Overdue', items: this.groups().overdue },
    { key: 'today', title: 'Today', items: this.groups().today },
    { key: 'upcoming', title: 'Upcoming', items: this.groups().upcoming },
  ]);

  done(f: FollowUp) {
    const lead = this.store.lead(f.leadId);
    if (lead) this.sheet().open(lead, f.type, f.id);
  }
}
