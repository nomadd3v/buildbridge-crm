import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import { fb, setSignedInHint } from './auth';

/** Signed-in state for the CRM screens. Provided by the signed-in route (crm.routes.ts). */
@Injectable()
export class Session {
  private readonly auth = inject(Auth);
  readonly user = toSignal(authState(this.auth), { initialValue: null });
  async signOut() {
    setSignedInHint(false);
    await (await fb()).signOutNow();
  }
}
