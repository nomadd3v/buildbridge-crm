import type { CapacitorConfig } from '@capacitor/cli';

// Demo wrapper: the app talks to the Firebase emulators on the build machine over Tailscale
// (plain http inside the tailnet), so the WebView is served as http://localhost and cleartext
// is allowed. A real Firebase project would drop both settings.
const config: CapacitorConfig = {
  appId: 'agency.buildbridge.crm',
  appName: 'BuildBridge CRM',
  webDir: 'dist/angular-firebase-spike/browser',
  server: { androidScheme: 'http', cleartext: true },
  android: { backgroundColor: '#fbf8f1' },
};

export default config;
