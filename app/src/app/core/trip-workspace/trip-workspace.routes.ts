import type { Routes } from '@angular/router';

const placeholder = () => import('../shell/placeholder-page.component');

/** Espacio del viaje con sus fases. Las fases son provisionales hasta S04–S06. */
export const TRIP_WORKSPACE_ROUTES: Routes = [
  {
    path: 'viajes/:tripId',
    loadComponent: () => import('./trip-workspace.component'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'planificador' },
      {
        path: 'planificador',
        title: 'Planificador · Traveler',
        data: {
          heading: 'Planificador',
          pending: 'El Planificador (mapa y rutas) llega en el sprint 4.',
        },
        loadComponent: placeholder,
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
