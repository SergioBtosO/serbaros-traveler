import type { Routes } from '@angular/router';

/**
 * «Mapa y rutas» del Planificador (`viajes/:tripId/planificador`, en core/trip-workspace). El
 * componente se carga en diferido: D3 y el atlas no entran en el bundle inicial (ADR-023).
 */
export const PLANNER_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Planificador · Traveler',
    loadComponent: () => import('./presentation/planner.page').then((m) => m.PlannerPage),
  },
];
