import type { Routes } from '@angular/router';

/** «Accesos» del Planificador (`viajes/:tripId/planificador/accesos`, TV2-021). */
export const TRIP_ACCESS_ROUTES: Routes = [
  {
    path: 'accesos',
    title: 'Accesos · Traveler',
    loadComponent: () => import('./presentation/access.page').then((m) => m.AccessPage),
  },
];
