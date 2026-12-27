import type { Routes } from '@angular/router';
import { DashboardStore } from './presentation/dashboard.store';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Dashboard (P02–P05). Las cuatro páginas comparten un DashboardStore por visita al dashboard. */
export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    providers: [DashboardStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: pageTitle(PAGES.myTrips),
        data: { heading: PAGES.myTrips },
        loadComponent: () => import('./presentation/trips.page').then((m) => m.TripsPage),
      },
      {
        path: 'viajes',
        pathMatch: 'full',
        redirectTo: '',
      },
      {
        path: 'finanzas',
        pathMatch: 'full',
        title: pageTitle(PAGES.finances),
        data: { heading: PAGES.finances },
        loadComponent: () => import('./presentation/finances.page').then((m) => m.FinancesPage),
      },
      {
        path: 'estadisticas',
        pathMatch: 'full',
        title: pageTitle(PAGES.statistics),
        data: { heading: PAGES.statistics },
        loadComponent: () => import('./presentation/statistics.page').then((m) => m.StatisticsPage),
      },
    ],
  },
];

/**
 * Página de impresión del informe del viaje (TV1-037, D-49): el PDF es la impresión del navegador.
 * Va en el shell (sus proveedores); al imprimir, su CSS oculta el shell (`@media print`).
 */
export const REPORT_ROUTES: Routes = [
  {
    path: 'imprimir/viajes/:tripId',
    title: pageTitle(PAGES.report),
    loadComponent: () =>
      import('./presentation/trip-report-print.page').then((m) => m.TripReportPrintPage),
  },
];
