import type { Routes } from '@angular/router';

/**
 * Fases de planning dentro del espacio del viaje (`viajes/:tripId`, en core/trip-workspace). El
 * componente se carga en diferido: D3 y el atlas no entran en el bundle inicial (ADR-023).
 */
export const PLANNER_ROUTES: Routes = [
  {
    path: 'planificador',
    title: 'Planificador · Traveler',
    data: { heading: 'Planificador' },
    loadComponent: () => import('./presentation/planner.page').then((m) => m.PlannerPage),
  },
];
