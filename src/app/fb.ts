// Firebase App + Auth, loaded on demand. Nothing here is in the initial bundle: the sign-in
// page renders without Firebase and only fetches this module when the rep signs in (or when a
// "signed in" hint says there may be a session to restore). The signed-in routes reuse the
// same app and Auth instance through AngularFire (crm.routes.ts).
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth, User, connectAuthEmulator, createUserWithEmailAndPassword, indexedDBLocalPersistence,
  initializeAuth, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { EMULATOR_HOST, FIREBASE_OPTIONS } from './firebase';

let auth: Auth | undefined;

/** initializeAuth with no popup/redirect resolver: email and password only, so the SDK never
 *  loads Google's gapi iframe and the app makes no third-party requests. */
export function fbAuth(): Auth {
  if (!auth) {
    const app = getApps().length ? getApp() : initializeApp(FIREBASE_OPTIONS);
    auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:4723`, { disableWarnings: true });
  }
  return auth;
}

export async function currentUser(): Promise<User | null> {
  const a = fbAuth();
  await a.authStateReady();
  return a.currentUser;
}
export const signIn = (email: string, password: string) => signInWithEmailAndPassword(fbAuth(), email, password);
export const register = (email: string, password: string) => createUserWithEmailAndPassword(fbAuth(), email, password);
export const signOutNow = () => signOut(fbAuth());
