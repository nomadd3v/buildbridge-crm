import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { routes } from './app.routes';
import { EMULATOR_HOST, FIREBASE_OPTIONS } from './firebase';

// Only Firebase App + Auth load up front. Firestore and Storage are provided by the
// signed-in route (app.routes.ts), so the sign-in page stays small.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    provideFirebaseApp(() => initializeApp(FIREBASE_OPTIONS)),
    provideAuth(() => {
      const auth = getAuth();
      connectAuthEmulator(auth, `http://${EMULATOR_HOST}:4723`, { disableWarnings: true });
      return auth;
    }),
  ],
};
