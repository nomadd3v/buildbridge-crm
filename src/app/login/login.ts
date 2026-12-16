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
        <img src="brand/wordmark-clear.svg" alt="BuildBridge" width="172" height="40" class="wordmark" />
        <h1 id="pitch-h"><span class="before">Field notes.</span> Filled in.</h1>
        <p>Talk through the visit on the way back to the car. The memo is transcribed, the lead is filled in, and you confirm every change before it is saved.</p>
        <ul class="label">
          <li>Leads and pipeline</li><li>Follow-up queue</li><li>Voice memo to CRM</li>
        </ul>
      </section>
      <form class="panel card" [formGroup]="form" (ngSubmit)="signIn()" aria-labelledby="signin-h">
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
    .wrap { min-height: 100dvh; display: grid; grid-template-columns: 5fr 7fr; align-items: center; gap: 0;
      max-width: 1180px; margin: 0 auto; padding: var(--s6) var(--s5); }
    .pitch { display: grid; gap: var(--s4); padding-right: var(--s6); border-right: 2px solid var(--bb-gold); }
    .wordmark { height: 36px; width: auto; }
    h1 { font-size: clamp(2rem, 4vw, 3.25rem); font-weight: 800; letter-spacing: -0.04em; line-height: 1; }
    .before { color: var(--bb-ink-faint); }
    .pitch p { color: var(--bb-ink-muted); max-width: 42ch; }
    .pitch ul { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--s2); }
    .pitch li::before { content: "→ "; color: var(--bb-ink-faint); }
    .card { padding: var(--s6); display: grid; gap: var(--s4); margin-left: var(--s6); max-width: 460px; width: 100%; }
    .actions { display: flex; gap: var(--s2); flex-wrap: wrap; }
    @media (max-width: 860px) {
      .wrap { grid-template-columns: 1fr; gap: var(--s5); padding: var(--s5) var(--s4); align-content: start; }
      .pitch { border-right: 0; border-bottom: 2px solid var(--bb-gold); padding: 0 0 var(--s5); }
      .card { margin: 0; padding: var(--s5); max-width: none; }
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
