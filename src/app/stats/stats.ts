import { Component, computed, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import { isoDay, pipelineStats } from '../crm/crm';

/** Pipeline stats: the four headline numbers and a stage funnel. */
@Component({
  selector: 'app-stats',
  imports: [CurrencyPipe, RouterLink],
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Pipeline</h1><p>Where every lead stands, by count and by value.</p></div></header>
      @if (store.leads() === undefined) {
        <div class="kpis">@for (i of [1, 2, 3, 4]; track i) { <div class="panel skeleton kpi-sk"></div> }</div>
      } @else if (store.leads()!.length === 0) {
        <div class="panel state"><h2>No pipeline yet</h2><p>Stats appear once you have leads.</p><a class="btn" routerLink="/leads">Go to leads</a></div>
      } @else {
        @let s = stats();
        <section class="kpis" aria-label="Headline numbers">
          <div class="kpi panel"><span class="label">Active Leads</span><b class="num">{{ s.activeLeads }}</b></div>
          <div class="kpi panel"><span class="label">Pipeline Value</span><b class="num">{{ s.pipelineValue | currency: 'USD' : 'symbol' : '1.0-0' }}</b></div>
          <div class="kpi panel"><span class="label">Won Revenue</span><b class="num">{{ s.wonRevenue | currency: 'USD' : 'symbol' : '1.0-0' }}</b></div>
          <div class="kpi panel" [class.warn]="s.overdueFollowUps > 0"><span class="label">Overdue Follow-ups</span><b class="num">{{ s.overdueFollowUps }}</b></div>
        </section>
        <section class="panel" aria-labelledby="fn-h">
          <div class="panel-head"><h2 id="fn-h">By stage</h2><span class="small faint">bar length = leads, relative to the busiest stage</span></div>
          <table class="funnel">
            <caption class="sr-only">Leads and value by stage</caption>
            <thead><tr><th scope="col">Stage</th><th scope="col" class="bar-col">Share</th><th scope="col">Leads</th><th scope="col">Value</th></tr></thead>
            <tbody>
              @for (b of s.byStage; track b.key) {
                <tr>
                  <th scope="row">{{ b.label }}</th>
                  <td class="bar-col"><span class="bar" [style.width.%]="max() ? (b.count / max()) * 100 : 0" [class.gold]="b.key === 'won'"></span></td>
                  <td class="num">{{ b.count }}</td>
                  <td class="num">{{ b.value | currency: 'USD' : 'symbol' : '1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      }
    </div>
  `,
  styles: `
    .kpis { display: grid; gap: var(--s3); grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .kpi { padding: var(--s4); display: grid; gap: var(--s2); }
    .kpi b { font-size: 1.875rem; font-weight: 750; letter-spacing: -0.03em; line-height: 1.1; }
    .kpi.warn b { color: var(--bb-error); }
    .kpi-sk { height: 96px; }
    .funnel { width: 100%; border-collapse: collapse; }
    .funnel th, .funnel td { padding: var(--s3) var(--s4); border-bottom: 1px solid var(--bb-line); text-align: left; font-weight: 400; }
    .funnel thead th { font: 500 var(--t-label) var(--bb-font-mono); letter-spacing: 0.09em; text-transform: uppercase; color: var(--bb-ink-muted); }
    .funnel tbody th { font-weight: 600; white-space: nowrap; }
    .funnel td.num { text-align: right; width: 1%; white-space: nowrap; }
    .bar-col { width: 60%; }
    .bar { display: block; height: 10px; min-width: 2px; background: var(--bb-edge); }
    .bar.gold { background: var(--bb-gold); }
    @media (max-width: 560px) { .bar-col { width: 30%; } .funnel th, .funnel td { padding: var(--s2) var(--s3); } }
  `,
})
export class Stats {
  protected readonly store = inject(CrmStore);
  protected readonly stats = computed(() => pipelineStats(this.store.leads() ?? [], this.store.followUps() ?? [], isoDay()));
  protected readonly max = computed(() => Math.max(0, ...this.stats().byStage.map((b) => b.count)));
}
