// A "demo-" project id runs only against the local emulators: no Google account,
// no cloud project, nothing leaves the machine.
export const PROJECT_ID = 'demo-call-desk';
export const FIREBASE_OPTIONS = {
  projectId: PROJECT_ID,
  apiKey: 'demo-key',
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  storageBucket: `${PROJECT_ID}.appspot.com`,
};
// The emulators run on whatever host served the page (localhost on the dev box).
export const EMULATOR_HOST = typeof location === 'undefined' ? '127.0.0.1' : location.hostname;
