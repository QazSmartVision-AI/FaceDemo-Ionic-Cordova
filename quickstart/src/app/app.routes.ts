import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'home', loadComponent: () => import('./pages/home.page').then((m) => m.HomePage) },
  { path: 'verify', loadComponent: () => import('./pages/verify.page').then((m) => m.VerifyPage) },
  { path: 'identify', loadComponent: () => import('./pages/identify.page').then((m) => m.IdentifyPage) },
];
