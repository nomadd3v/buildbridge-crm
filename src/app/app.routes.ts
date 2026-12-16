import { Routes } from '@angular/router';
import { signedIn, signedOut } from './auth';

export const routes: Routes = [
  { path: 'login', title: 'Sign in · BuildBridge CRM', canActivate: [signedOut], loadComponent: () => import('./login/login').then((m) => m.Login) },
  { path: '', canActivate: [signedIn], loadChildren: () => import('./crm.routes').then((m) => m.CRM_ROUTES) },
  { path: '**', redirectTo: '' },
];
