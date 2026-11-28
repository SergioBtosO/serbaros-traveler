import type { Routes } from '@angular/router';

/** Fase «Reservas» (`viajes/:tripId/reservas`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const BOOKINGS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Reservas · Traveler',
    loadComponent: () => import('./presentation/bookings.page').then((m) => m.BookingsPage),
  },
];
