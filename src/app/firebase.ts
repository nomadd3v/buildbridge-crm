// A "demo-" project id runs only against the local emulators: no Google account,
// no cloud project, nothing leaves the machine.
export const PROJECT_ID = 'demo-call-desk';
export const FIREBASE_OPTIONS = {
  projectId: PROJECT_ID,
  apiKey: 'demo-key',
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  storageBucket: `${PROJECT_ID}.appspot.com`,
};
// The emulators run on whatever host served the page (localhost on the dev box). The Android
// build (`npm run build:android`) serves the page from the app itself, so it bakes in the host
// of the machine running the emulators instead (EMULATOR_HOST_OVERRIDE, an Angular `define`).
declare const EMULATOR_HOST_OVERRIDE: string | undefined;
export const EMULATOR_HOST =
  typeof EMULATOR_HOST_OVERRIDE !== 'undefined' ? EMULATOR_HOST_OVERRIDE
  : typeof location === 'undefined' ? '127.0.0.1' : location.hostname;
