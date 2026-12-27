import type { Routes } from '@angular/router';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/** Fase «Balance» (`viajes/:tripId/balance`, en core/trip-workspace). Se carga en diferido (ADR-023). */
export const FINANCE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle(PAGES.balance),
    loadComponent: () => import('./presentation/balance.page').then((m) => m.BalancePage),
  },
];
