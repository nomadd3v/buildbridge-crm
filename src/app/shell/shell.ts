import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../session';
import { CrmStore } from '../crm/crm.store';
import { isoDay } from '../crm/crm';

/** App shell: sidebar on desktop, bottom tab bar on phones. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <aside class="side" aria-label="Main">
      <a routerLink="/leads" class="brand">
        <span class="sr-only">BuildBridge</span><span class="logo" aria-hidden="true">Buil<span class="seam">d<i></i><b>b</b></span>ridge</span>
        <span class="crm">CRM</span>
      </a>
      <nav>
        @for (n of nav; track n.path) {
          <a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: n.path === '/calls' }">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="n.icon" /></svg>
            <span class="nav-text">{{ n.label }}</span>
            @if (badge(n.path); as b) { <span class="badge num" [attr.aria-label]="b + ' waiting'">{{ b }}</span> }
          </a>
        }
      </nav>
      <div class="me">
        <span class="small faint who">{{ session.user()?.email }}</span>
        <button class="btn btn-sm btn-ghost" (click)="signOut()">Sign out</button>
      </div>
    </aside>
    <div class="main-col">
      <header class="top">
        <a routerLink="/leads" class="top-mark logo"><span class="sr-only">BuildBridge CRM home</span><span aria-hidden="true">Buil<span class="seam">d<i></i><b>b</b></span>ridge</span></a>
        <span class="label sample">Sample data only</span>
        <a class="btn btn-sm btn-primary" routerLink="/memos">Record memo</a>
      </header>
      @if (store.error()) { <p class="alert" role="alert">{{ store.error() }}</p> }
      <main id="main" tabindex="-1"><router-outlet /></main>
    </div>
  `,
  styles: `
    :host { display: grid; grid-template-columns: var(--sidebar) 1fr; min-height: 100dvh; }
    .skip { position: absolute; left: -9999px; top: 8px; z-index: 10; background: var(--yellow); color: var(--ink); border: var(--line); border-radius: var(--pill); padding: 8px 14px; font-weight: 700; }
    .skip:focus { left: 8px; }
    .side { position: sticky; top: 0; height: 100dvh; display: flex; flex-direction: column; gap: var(--s5);
      padding: var(--s5) var(--s3); background: var(--paper); border-right: var(--line); }
    .brand { display: flex; align-items: center; gap: var(--s2); padding: var(--s1) var(--s2) 0; text-decoration: none; color: var(--ink); }
    .crm { font: 800 0.6875rem/1 var(--sans); letter-spacing: 0.12em; background: var(--ink); color: var(--paper); border-radius: var(--pill); padding: 4px 7px; }
    nav { display: grid; gap: 4px; }
    nav a { display: flex; align-items: center; gap: var(--s3); min-height: 40px; padding: 0 var(--s3); border-radius: var(--pill);
      color: var(--ink); text-decoration: none; font-weight: 600; position: relative;
      transition: background var(--fast) var(--ease), color var(--fast) var(--ease); }
    nav a:hover { background: var(--wash); }
    nav a.active { background: var(--ink); color: var(--paper); }
    nav svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
    .badge { margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: var(--pill); display: inline-grid; place-items: center;
      font: 800 11px/1 var(--sans); background: var(--yellow); color: var(--ink); border: 1.5px solid var(--ink); }
    .me { margin-top: auto; display: grid; gap: var(--s2); padding: var(--s3) var(--s2) 0; border-top: 2px solid var(--rule); }
    .who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .me .btn { justify-self: start; padding-left: 0; }
    .main-col { min-width: 0; display: flex; flex-direction: column; }
    .top { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: var(--s3); justify-content: flex-end;
      min-height: 56px; padding: 0 var(--s5); background: var(--paper); border-bottom: 2px solid var(--rule); }
    .top-mark { display: none; margin-right: auto; font-size: 1.2rem; }
    .sample { margin-right: auto; }
    main { flex: 1; outline: none; }
    .alert { margin: var(--s4) var(--s5) 0; }
    @media (max-width: 860px) {
      :host { grid-template-columns: 1fr; padding-bottom: 64px; }
      .side { position: fixed; inset: auto 0 0 0; height: 64px; z-index: 5; flex-direction: row; padding: 0; gap: 0;
        border-right: 0; border-top: var(--line); }
      .brand, .me { display: none; }
      nav { display: flex; width: 100%; }
      nav { gap: 0; }
      nav a { flex: 1; flex-direction: column; justify-content: center; gap: 2px; min-height: 64px; padding: 0; font-size: 11px; border-radius: 0; }
      .badge { position: absolute; top: 6px; left: calc(50% + 6px); margin: 0; }
      .top { padding: 0 var(--s4); }
      .top-mark { display: inline-flex; }
      .sample { margin-right: 0; }
    }
    @media (max-width: 480px) { .top .btn { display: none; } }
  `,
})
export class Shell {
  protected readonly session = inject(Session);
  protected readonly store = inject(CrmStore);
  private readonly router = inject(Router);

  protected readonly nav = [
    { path: '/leads', label: 'Leads', icon: 'M4 6h16M4 12h16M4 18h10' },
    { path: '/follow-ups', label: 'Follow-ups', icon: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
    { path: '/stats', label: 'Pipeline', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    { path: '/memos', label: 'Voice memos', icon: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3' },
    { path: '/calls', label: 'Call log', icon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z' },
  ];

  private readonly counts = computed(() => ({
    '/follow-ups': (this.store.followUps() ?? []).filter((f) => !f.completed && f.date <= isoDay()).length,
    '/memos': (this.store.memos() ?? []).filter((m) => m.status === 'transcribed').length,
  }));
  protected badge(path: string): number { return (this.counts() as Record<string, number>)[path] ?? 0; }

  async signOut() {
    await this.session.signOut();
    await this.router.navigateByUrl('/login');
  }
}
