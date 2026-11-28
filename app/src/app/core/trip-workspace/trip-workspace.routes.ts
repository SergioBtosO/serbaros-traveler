import type { Routes } from '@angular/router';
import { AGENDA_ROUTES } from '@/features/agenda/agenda.routes';
import { BOOKINGS_ROUTES } from '@/features/bookings/bookings.routes';
import { PLANNER_ROUTES } from '@/features/planning/planning.routes';
import { TRIP_PLANNER_ROUTES } from '@/features/trips/trips.routes';

const placeholder = () => import('../shell/placeholder-page.component');

/** Espacio del viaje con sus fases: Planificador (S04), Reservas y Agenda (S05); Balance llega en S06. */
export const TRIP_WORKSPACE_ROUTES: Routes = [
  {
    path: 'viajes/:tripId',
    loadComponent: () => import('./trip-workspace.component'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'planificador' },
      {
        path: 'planificador',
        data: { heading: 'Planificador' },
        loadComponent: () => import('./planner-layout.component'),
        children: [...PLANNER_ROUTES, ...TRIP_PLANNER_ROUTES],
      },
      { path: 'reservas', data: { heading: 'Reservas' }, children: BOOKINGS_ROUTES },
      { path: 'agenda', data: { heading: 'Agenda' }, children: AGENDA_ROUTES },
      {
        path: 'balance',
        title: 'Balance · Traveler',
        data: { heading: 'Balance', pending: 'El balance llega en el sprint 6.' },
        loadComponent: placeholder,
      },
    ],
  },
];
