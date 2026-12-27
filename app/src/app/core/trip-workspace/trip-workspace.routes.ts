import type { Routes } from '@angular/router';
import { TRIP_ACCESS_ROUTES } from '@/features/access/access.routes';
import { AGENDA_ROUTES } from '@/features/agenda/agenda.routes';
import { BOOKINGS_ROUTES } from '@/features/bookings/bookings.routes';
import { FINANCE_ROUTES } from '@/features/finance/finance.routes';
import { PLANNER_ROUTES } from '@/features/planning/planning.routes';
import { locateTrip, TRIP_PLANNER_ROUTES } from '@/features/trips/trips.routes';
import { PAGE_TEXTS } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Espacio del viaje con sus fases: Planificador (S04), Reservas y Agenda (S05) y Balance (S06). */
export const TRIP_WORKSPACE_ROUTES: Routes = [
  {
    path: 'viajes/:tripId',
    canActivate: [locateTrip],
    loadComponent: () => import('./trip-workspace.component'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'planificador' },
      {
        path: 'planificador',
        data: { heading: PAGES.planner },
        loadComponent: () => import('./planner-layout.component'),
        children: [...PLANNER_ROUTES, ...TRIP_PLANNER_ROUTES, ...TRIP_ACCESS_ROUTES],
      },
      { path: 'reservas', data: { heading: PAGES.bookings }, children: BOOKINGS_ROUTES },
      { path: 'agenda', data: { heading: PAGES.agenda }, children: AGENDA_ROUTES },
      { path: 'balance', data: { heading: PAGES.balance }, children: FINANCE_ROUTES },
    ],
  },
];
