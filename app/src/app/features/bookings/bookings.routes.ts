import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Fase «Reservas» (`viajes/:tripId/reservas`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const BOOKINGS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle(PAGES.bookings),
    loadComponent: () => import('./presentation/bookings.page').then((m) => m.BookingsPage),
  },
];
