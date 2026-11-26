import type { Routes } from '@angular/router';
import { provideDataPortabilityFeature } from './data-portability.providers';

/**
 * Respaldo y datos (TV1-024, D-26, D-30), dentro del shell. El shell carga este archivo con
 * `loadChildren` diferido, así la feature y sus proveedores quedan fuera del bundle inicial (ADR-023).
 */
export const DATA_PORTABILITY_ROUTES: Routes = [
  {
    path: '',
    title: 'Respaldo y datos · Traveler',
    data: { heading: 'Respaldo y datos' },
    providers: [provideDataPortabilityFeature()],
    loadComponent: () => import('./presentation/backup.page').then((m) => m.BackupPage),
  },
];
