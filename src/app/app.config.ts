import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';

// A "demo-" project id runs only against the local emulators: no Google
// account, no cloud project, nothing leaves the machine.
const PROJECT_ID = 'demo-call-desk';
// The emulators run on whatever host served the page (localhost on the dev box).
const EMULATOR_HOST = typeof location === 'undefined' ? '127.0.0.1' : location.hostname;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideFirebaseApp(() => initializeApp({ projectId: PROJECT_ID, apiKey: 'demo-key', authDomain: `${PROJECT_ID}.firebaseapp.com` })),
    provideAuth(() => {
      const auth = getAuth();
      connectAuthEmulator(auth, `http://${EMULATOR_HOST}:4723`, { disableWarnings: true });
      return auth;
    }),
    provideFirestore(() => {
      const db = getFirestore();
      connectFirestoreEmulator(db, EMULATOR_HOST, 4724);
      return db;
    }),
  ],
};
