import { Routes } from '@angular/router';
import { getApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, getFirestore, provideFirestore } from '@angular/fire/firestore';
import { connectStorageEmulator, getStorage, provideStorage } from '@angular/fire/storage';
import { EMULATOR_HOST } from './firebase';
import { CrmStore } from './crm/crm.store';
import { CallService } from './data/call.service';
import { Shell } from './shell/shell';
import { Session } from './session';

// Everything behind sign-in. Loaded lazily, so Firestore and Storage stay out of the
// initial bundle and the sign-in page only pays for Auth.
const T = (t: string) => `${t} · BuildBridge CRM`;

export const CRM_ROUTES: Routes = [
  {
    path: '',
    component: Shell,
    providers: [
      // The signedIn guard has already initialised the app and Auth (fb.ts); reuse them.
      provideFirebaseApp(() => getApp()),
      provideAuth(() => getAuth()),
      provideFirestore(() => {
        const db = getFirestore();
        connectFirestoreEmulator(db, EMULATOR_HOST, 4724);
        return db;
      }),
      provideStorage(() => {
        const s = getStorage();
        connectStorageEmulator(s, EMULATOR_HOST, 4729);
        return s;
      }),
      Session,
      CrmStore,
      CallService,
    ],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'leads' },
      { path: 'leads', title: T('Leads'), loadComponent: () => import('./leads/leads').then((m) => m.Leads) },
      { path: 'leads/:id', title: T('Lead'), loadComponent: () => import('./leads/lead-detail').then((m) => m.LeadDetail) },
      { path: 'follow-ups', title: T('Follow-ups'), loadComponent: () => import('./follow-ups/follow-ups').then((m) => m.FollowUps) },
      { path: 'stats', title: T('Pipeline'), loadComponent: () => import('./stats/stats').then((m) => m.Stats) },
      { path: 'memos', title: T('Voice memos'), loadComponent: () => import('./memos/memos').then((m) => m.Memos) },
      { path: 'memos/:id', title: T('Process Transcript'), loadComponent: () => import('./memos/memo-review').then((m) => m.MemoReview) },
      { path: 'calls', title: T('Call log'), loadComponent: () => import('./desk/desk').then((m) => m.Desk) },
    ],
  },
];
