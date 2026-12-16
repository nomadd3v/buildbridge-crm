import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router } from '@angular/router';
import { Auth, authState, signOut } from '@angular/fire/auth';
import { map, take } from 'rxjs';

/** Signed-in state for the whole app. Only Auth lives in the initial bundle. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  readonly user = toSignal(authState(this.auth), { initialValue: null });
  get uid(): string {
    const u = this.auth.currentUser;
    if (!u) throw new Error('Not signed in');
    return u.uid;
  }
  signOut() { return runInInjectionContext(this.injector, () => signOut(this.auth)); }
}

const firstAuth = () => authState(inject(Auth)).pipe(take(1));

export const signedIn: CanActivateFn = () => {
  const router = inject(Router);
  return firstAuth().pipe(map((u) => (u ? true : router.parseUrl('/login'))));
};
export const signedOut: CanActivateFn = () => {
  const router = inject(Router);
  return firstAuth().pipe(map((u) => (u ? router.parseUrl('/leads') : true)));
};
