import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

// A tiny "was signed in" hint so /login can render without loading Firebase at all.
// It is only a hint: the signed-in guard always asks Firebase, and clears it when stale.
const HINT = 'bbcrm.signedIn';
export const setSignedInHint = (on: boolean) => {
  try { on ? localStorage.setItem(HINT, '1') : localStorage.removeItem(HINT); } catch { /* storage blocked */ }
};
const hasHint = () => { try { return localStorage.getItem(HINT) === '1'; } catch { return false; } };

export const fb = () => import('./fb');

export const signedIn: CanActivateFn = async () => {
  const router = inject(Router);
  void import('./crm.routes'); // fetch the CRM chunk while Auth restores the session
  const user = await (await fb()).currentUser();
  if (!user) { setSignedInHint(false); return router.parseUrl('/login'); }
  setSignedInHint(true);
  return true;
};

export const signedOut: CanActivateFn = async () => {
  if (!hasHint()) return true;
  const router = inject(Router);
  const user = await (await fb()).currentUser();
  if (!user) { setSignedInHint(false); return true; }
  return router.parseUrl('/leads');
};
