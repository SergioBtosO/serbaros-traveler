import type { Routes } from '@angular/router';

/** Respaldo y datos (TV1-022–024), dentro del shell. Requiere `provideDataPortabilityFeature()`. */
export const DATA_PORTABILITY_ROUTES: Routes = [
  {
    path: 'respaldo',
    title: 'Respaldo y datos · Traveler',
    data: { heading: 'Respaldo y datos' },
    loadComponent: () => import('./presentation/backup.page').then((m) => m.BackupPage),
  },
];
