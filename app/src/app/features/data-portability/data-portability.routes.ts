import type { Routes } from '@angular/router';
import { provideDataPortabilityFeature } from './data-portability.providers';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/**
 * Respaldo y datos (TV1-024, D-26, D-30), dentro del shell. El shell carga este archivo con
 * `loadChildren` diferido, así la feature y sus proveedores quedan fuera del bundle inicial (ADR-023).
 */
export const DATA_PORTABILITY_ROUTES: Routes = [
  {
    path: '',
    title: pageTitle(PAGES.backup),
    data: { heading: PAGES.backup },
    providers: [provideDataPortabilityFeature()],
    loadComponent: () => import('./presentation/backup.page').then((m) => m.BackupPage),
  },
];
