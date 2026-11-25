import type { Routes } from '@angular/router';
import { requireNoTraveler } from './presentation/traveler.guards';

/** Portada sin perfil (P01). Va fuera del shell, a pantalla completa, como en el legacy. */
export const WELCOME_ROUTES: Routes = [
  {
    path: 'bienvenida',
    title: 'Bienvenida · Traveler',
    canActivate: [requireNoTraveler],
    loadComponent: () => import('./presentation/onboarding.page').then((m) => m.OnboardingPage),
  },
];

/** Página de perfil (P07), dentro del shell. */
export const PROFILE_ROUTES: Routes = [
  {
    path: 'perfil',
    title: 'Mi perfil · Traveler',
    data: { heading: 'Mi perfil' },
    loadComponent: () => import('./presentation/profile.page').then((m) => m.ProfilePage),
  },
];
