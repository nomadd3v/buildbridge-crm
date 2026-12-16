import { Component, EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { Auth, signOut } from '@angular/fire/auth';
import { CallService } from './data/call.service';
import { Desk } from './desk/desk';
import { Login } from './login/login';

/** Shell: shows sign-in or the desk depending on the live auth state. */
@Component({
  selector: 'app-root',
  imports: [Desk, Login],
  styleUrl: './app.css',
  template: `
    <header>
      <h1>Call Desk <small>Angular + Firebase spike</small></h1>
      @if (svc.user(); as u) {
        <span class="who">{{ u.email }} <button class="ghost" (click)="signOut()">Sign out</button></span>
      }
    </header>
    <main>
      @if (svc.user()) { <app-desk /> } @else { <app-login /> }
    </main>
  `,
})
export class App {
  protected readonly svc = inject(CallService);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  signOut() { return runInInjectionContext(this.injector, () => signOut(this.auth)); }
}
