import type { Routes } from '@angular/router';
import { requireNoTraveler } from './presentation/traveler.guards';
import { PAGE_TEXTS, pageTitle } from '@/shared/i18n/page.texts';

const PAGES = PAGE_TEXTS();

/**
 * Guard de las rutas con Viajero, exportado aquí y no solo en `ui.ts`: importarlo del barril de UI
 * arrastraba al bundle inicial el diálogo de cerrar sesión con alert-dialog y CDK (ADR-023, S03 M1).
 */
export { requireTraveler } from './presentation/traveler.guards';

/** Portada sin perfil (P01). Va fuera del shell, a pantalla completa, como en el legacy. */
export const WELCOME_ROUTES: Routes = [
  {
    path: 'bienvenida',
    title: pageTitle(PAGES.welcome),
    canActivate: [requireNoTraveler],
    loadComponent: () => import('./presentation/onboarding.page').then((m) => m.OnboardingPage),
  },
];

/** Página de perfil (P07), dentro del shell. */
export const PROFILE_ROUTES: Routes = [
  {
    path: 'perfil',
    title: pageTitle(PAGES.myProfile),
    data: { heading: PAGES.myProfile },
    loadComponent: () => import('./presentation/profile.page').then((m) => m.ProfilePage),
  },
];
