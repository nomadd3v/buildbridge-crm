import { Component, EnvironmentInjector, inject, runInInjectionContext, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from '@angular/fire/auth';

/** Email and password sign-in against the Firebase Auth emulator. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <main class="wrap">
      <section class="pitch" aria-labelledby="pitch-h">
        <p class="logo big"><span class="sr-only">BuildBridge CRM</span><span aria-hidden="true">Buil<span class="seam">d<i></i><b>b</b></span>ridge</span><span class="crm" aria-hidden="true">CRM</span></p>
        <h1 id="pitch-h">Field notes. <span class="marker">Filled in.</span></h1>
        <p>Talk through the visit on the way back to the car. The memo is transcribed, the lead is filled in, and you confirm every change before it is saved.</p>
        <ul class="kick">
          <li>Leads and pipeline</li><li>Follow-up queue</li><li>Voice memo to CRM</li>
        </ul>
      </section>
      <form class="panel pop card" [formGroup]="form" (ngSubmit)="signIn()" aria-labelledby="signin-h">
        <h2 id="signin-h">Sign in to BuildBridge CRM</h2>
        <label class="field"><span>Email</span><input class="input" type="email" formControlName="email" autocomplete="username" /></label>
        <label class="field"><span>Password</span><input class="input" type="password" formControlName="password" autocomplete="current-password" /></label>
        @if (error()) { <p class="alert" role="alert">{{ error() }}</p> }
        <div class="actions">
          <button class="btn btn-primary" type="submit" [disabled]="form.invalid || busy()">Sign in</button>
          <button class="btn" type="button" [disabled]="form.invalid || busy()" (click)="register()">Create account</button>
        </div>
        <p class="small muted">Local demo on the Firebase emulator. Any email works; password 6+ characters. Sample data only.</p>
      </form>
    </main>
  `,
  styles: `
    .wrap { min-height: 100dvh; display: grid; grid-template-columns: 6fr 5fr; align-items: center; gap: var(--s7);
      max-width: 1120px; margin: 0 auto; padding: var(--s6) var(--s5); }
    .pitch { display: grid; gap: var(--s4); }
    .big { font-size: 1.6rem; gap: var(--s2); }
    .crm { font: 800 0.75rem/1 var(--sans); letter-spacing: 0.12em; background: var(--ink); color: var(--paper); border-radius: var(--pill); padding: 5px 8px; align-self: center; }
    h1 { font-size: clamp(2.4rem, 5.4vw, 4rem); line-height: 1.02; margin-top: var(--s3); }
    /* fixed box so the late-loading marker font cannot shift the form below */
    h1 .marker { color: var(--violet); display: block; white-space: nowrap; height: 1.15em; line-height: 1.15; margin-top: 0.05em; }
    .pitch > p:not(.logo) { color: var(--body); font-size: 1.0625rem; max-width: 40ch; }
    .kick { list-style: none; padding: 0; margin: var(--s2) 0 0; display: flex; flex-wrap: wrap; gap: var(--s2); }
    .kick li { font: 700 var(--t-label)/1 var(--sans); letter-spacing: 0.12em; text-transform: uppercase; border: 2px solid var(--ink); border-radius: var(--pill); padding: 7px 11px; }
    .card { --c: var(--pink); padding: var(--s6); display: grid; gap: var(--s4); max-width: 440px; width: 100%; justify-self: end; }
    .actions { display: flex; gap: var(--s3); flex-wrap: wrap; }
    @media (max-width: 860px) {
      .wrap { grid-template-columns: 1fr; gap: var(--s6); padding: var(--s5) var(--s4) var(--s6); align-content: start; }
      .card { padding: var(--s5); max-width: none; justify-self: stretch; }
    }
  `,
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly injector = inject(EnvironmentInjector);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  signIn() { return this.run(() => signInWithEmailAndPassword(this.auth, this.v.email, this.v.password)); }
  register() { return this.run(() => createUserWithEmailAndPassword(this.auth, this.v.email, this.v.password)); }

  private get v() { return this.form.getRawValue(); }

  private async run(fn: () => Promise<unknown>) {
    this.busy.set(true);
    this.error.set('');
    try {
      await runInInjectionContext(this.injector, fn);
      await this.router.navigateByUrl('/leads');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message.replace('Firebase: ', '') : 'Sign-in failed');
    } finally { this.busy.set(false); }
  }
}
