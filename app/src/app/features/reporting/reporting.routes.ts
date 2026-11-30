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
        title: 'Inicio · Traveler',
        data: { heading: 'Inicio' },
        loadComponent: () => import('./presentation/home.page').then((m) => m.HomePage),
      },
      {
        path: 'viajes',
        pathMatch: 'full',
        title: 'Mis viajes · Traveler',
        data: { heading: 'Mis viajes' },
        loadComponent: () => import('./presentation/trips.page').then((m) => m.TripsPage),
      },
      {
        path: 'finanzas',
        title: 'Finanzas · Traveler',
        data: {
          heading: 'Finanzas',
          emptyTitle: 'Aún no hay presupuestos',
          emptyText:
            'Cuando crees un viaje, aquí verás hospedaje, comida, transporte y el total grupal.',
        },
        loadComponent: () =>
          import('./presentation/pending-module.page').then((m) => m.PendingModulePage),
      },
      {
        path: 'estadisticas',
        title: 'Estadísticas · Traveler',
        data: {
          heading: 'Estadísticas',
          emptyTitle: 'Todavía no hay países pintados en tus viajes.',
          emptyText: 'Sin tramos de transporte registrados todavía.',
        },
        loadComponent: () =>
          import('./presentation/pending-module.page').then((m) => m.PendingModulePage),
      },
    ],
  },
];

/**
 * Página de impresión del informe del viaje (TV1-037, D-49): el PDF es la impresión del navegador.
 * Va en el shell (sus proveedores); la fase 2 decide si la saca del layout con el CSS de impresión.
 */
export const REPORT_ROUTES: Routes = [
  {
    path: 'imprimir/viajes/:tripId',
    title: 'Informe · Traveler',
    loadComponent: () =>
      import('./presentation/trip-report-print.page').then((m) => m.TripReportPrintPage),
  },
];
