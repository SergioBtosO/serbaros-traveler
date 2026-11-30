import type { Routes } from '@angular/router';

/** Fase «Balance» (`viajes/:tripId/balance`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const FINANCE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Balance · Traveler',
    loadComponent: () => import('./presentation/balance.page').then((m) => m.BalancePage),
  },
];
