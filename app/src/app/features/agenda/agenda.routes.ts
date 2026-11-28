import type { Routes } from '@angular/router';

/** Fase «Agenda» (`viajes/:tripId/agenda`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const AGENDA_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Agenda · Traveler',
    loadComponent: () => import('./presentation/agenda.page').then((m) => m.AgendaPage),
  },
];
