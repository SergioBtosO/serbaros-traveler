import type { Routes } from '@angular/router';
import { NOTIFICATIONS_ROUTES } from '@/features/notifications/notifications.routes';
import { PROFILE_ROUTES, WELCOME_ROUTES } from '@/features/profile/profile.routes';
import { requireTraveler } from '@/features/profile/ui';
import { DASHBOARD_ROUTES } from '@/features/reporting/reporting.routes';
import { NEW_TRIP_REDIRECT_ROUTES, TRIP_MODAL_ROUTES } from '@/features/trips/trips.routes';
import { TRIP_WORKSPACE_ROUTES } from './core/trip-workspace/trip-workspace.routes';

/**
 * Rutas de la app (TV1-015). La portada va fuera del shell; el resto exige un Viajero (requireTraveler).
 * Cada feature aporta sus rutas lazy por su `<feature>.routes.ts` (DR-15).
 */
export const routes: Routes = [
  ...WELCOME_ROUTES,
  {
    path: '',
    canActivate: [requireTraveler],
    loadComponent: () => import('./core/shell/shell.component'),
    children: [
      ...NEW_TRIP_REDIRECT_ROUTES,
      ...DASHBOARD_ROUTES,
      ...TRIP_WORKSPACE_ROUTES,
      ...NOTIFICATIONS_ROUTES,
      ...PROFILE_ROUTES,
      ...TRIP_MODAL_ROUTES,
    ],
  },
  { path: '**', redirectTo: '' },
];
