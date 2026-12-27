import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/**
 * «Resumen» (P08), «Mapa y rutas» y «Presupuesto» (TV1-030) del Planificador (`viajes/:tripId/planificador`, en core/trip-workspace). El
 * componente se carga en diferido: D3 y el atlas no entran en el bundle inicial (ADR-023).
 */
export const PLANNER_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle(PAGES.planner),
    loadComponent: () => import('./presentation/planner.page').then((m) => m.PlannerPage),
  },
  {
    path: 'mapa',
    title: pageTitle(PAGES.map),
    loadComponent: () =>
      import('./presentation/map/planner-map.page').then((m) => m.PlannerMapPage),
  },
  {
    path: 'resumen',
    title: pageTitle(PAGES.summary),
    loadComponent: () => import('./presentation/summary/summary.page').then((m) => m.SummaryPage),
  },
  {
    path: 'presupuesto',
    title: pageTitle(PAGES.budget),
    loadComponent: () => import('./presentation/budget/budget.page').then((m) => m.BudgetPage),
  },
];
