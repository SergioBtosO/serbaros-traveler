import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** «Accesos» del Planificador (`viajes/:tripId/planificador/accesos`, TV2-021). */
export const TRIP_ACCESS_ROUTES: Routes = [
  {
    path: 'accesos',
    title: pageTitle(PAGES.access),
    loadComponent: () => import('./presentation/access.page').then((m) => m.AccessPage),
  },
];
