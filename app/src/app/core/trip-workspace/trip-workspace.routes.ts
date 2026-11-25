import type { Routes } from '@angular/router';

const placeholder = () => import('../shell/placeholder-page.component');

/** Nuevo viaje (M02) y espacio del viaje con sus fases. Provisionales hasta S03–S06. */
export const TRIP_WORKSPACE_ROUTES: Routes = [
  {
    path: 'viajes/nuevo',
    title: 'Nuevo viaje · Traveler',
    data: {
      heading: 'Nuevo viaje',
      pending: 'La creación de viajes llega en el sprint 3, con el dominio de viajes.',
    },
    loadComponent: placeholder,
  },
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
