import type { Routes } from '@angular/router';
import { DashboardStore } from './presentation/dashboard.store';

/** Dashboard (P02–P05). Las cuatro páginas comparten un DashboardStore por visita al dashboard. */
export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    providers: [DashboardStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Mis viajes · Traveler',
        data: { heading: 'Mis viajes' },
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
        title: 'Finanzas · Traveler',
        data: { heading: 'Finanzas' },
        loadComponent: () => import('./presentation/finances.page').then((m) => m.FinancesPage),
      },
      {
        path: 'estadisticas',
        pathMatch: 'full',
        title: 'Estadísticas · Traveler',
        data: { heading: 'Estadísticas' },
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
    title: 'Informe · Traveler',
    loadComponent: () =>
      import('./presentation/trip-report-print.page').then((m) => m.TripReportPrintPage),
  },
];
