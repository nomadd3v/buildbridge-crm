import { Component, EnvironmentInjector, inject, runInInjectionContext, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Auth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from '@angular/fire/auth';

/** Email and password sign-in against the Firebase Auth emulator. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <form class="card login" [formGroup]="form" (ngSubmit)="signIn()">
      <h2>Agent sign-in</h2>
      <label>Email <input type="email" formControlName="email" autocomplete="username" /></label>
      <label>Password <input type="password" formControlName="password" autocomplete="current-password" /></label>
      @if (error()) { <p class="err">{{ error() }}</p> }
      <div class="row">
        <button type="submit" [disabled]="form.invalid || busy()">Sign in</button>
        <button type="button" class="ghost" [disabled]="form.invalid || busy()" (click)="register()">Create agent</button>
      </div>
      <p class="hint">Local emulator only. Any email works; password 6+ characters.</p>
    </form>
  `,
})
export class Login {
  private readonly auth = inject(Auth);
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
    try { await runInInjectionContext(this.injector, fn); }
    catch (e) { this.error.set(e instanceof Error ? e.message.replace('Firebase: ', '') : 'Sign-in failed'); }
    finally { this.busy.set(false); }
  }
}
