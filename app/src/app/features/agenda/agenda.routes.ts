import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Fase «Agenda» (`viajes/:tripId/agenda`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const AGENDA_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle(PAGES.agenda),
    loadComponent: () => import('./presentation/agenda.page').then((m) => m.AgendaPage),
  },
];
