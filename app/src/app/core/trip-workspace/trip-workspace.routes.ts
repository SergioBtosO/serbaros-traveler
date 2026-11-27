import type { Routes } from '@angular/router';
import { PLANNER_ROUTES } from '@/features/planning/planning.routes';
import { TRIP_PLANNER_ROUTES } from '@/features/trips/trips.routes';

const placeholder = () => import('../shell/placeholder-page.component');

/** Espacio del viaje con sus fases. El Planificador llega en S04; las demás fases, en S05–S06. */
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
      {
        path: 'reservas',
        title: 'Reservas · Traveler',
        data: { heading: 'Reservas', pending: 'Las reservas llegan en el sprint 5.' },
        loadComponent: placeholder,
      },
      {
        path: 'agenda',
        title: 'Agenda · Traveler',
        data: { heading: 'Agenda', pending: 'La agenda llega en el sprint 5.' },
        loadComponent: placeholder,
      },
      {
        path: 'balance',
        title: 'Balance · Traveler',
        data: { heading: 'Balance', pending: 'El balance llega en el sprint 6.' },
        loadComponent: placeholder,
      },
    ],
  },
];
