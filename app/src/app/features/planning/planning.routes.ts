import type { Routes } from '@angular/router';

/**
 * «Resumen» (P08), «Mapa y rutas» y «Presupuesto» (TV1-030) del Planificador (`viajes/:tripId/planificador`, en core/trip-workspace). El
 * componente se carga en diferido: D3 y el atlas no entran en el bundle inicial (ADR-023).
 */
export const PLANNER_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Planificador · Traveler',
    loadComponent: () => import('./presentation/planner.page').then((m) => m.PlannerPage),
  },
  {
    path: 'mapa',
    title: 'Mapa · Traveler',
    loadComponent: () =>
      import('./presentation/map/planner-map.page').then((m) => m.PlannerMapPage),
  },
  {
    path: 'resumen',
    title: 'Resumen · Traveler',
    loadComponent: () => import('./presentation/summary/summary.page').then((m) => m.SummaryPage),
  },
  {
    path: 'presupuesto',
    title: 'Presupuesto · Traveler',
    loadComponent: () => import('./presentation/budget/budget.page').then((m) => m.BudgetPage),
  },
];
