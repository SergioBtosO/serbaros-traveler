import type { Routes } from '@angular/router';
import { requireTraveler, WELCOME_ROUTES } from '@/features/profile/profile.routes';

/**
 * Rutas de la app (TV1-015). La portada va fuera del shell; el resto exige un Viajero (requireTraveler).
 * El shell, sus rutas y los proveedores de sus features se cargan con `import()` diferido
 * (`core/shell/shell.routes.ts`): fuera del bundle inicial (ADR-023, segunda opinión S03, M1).
 */
export const routes: Routes = [
  ...WELCOME_ROUTES,
  {
    path: 'invitacion',
    loadChildren: () =>
      import('./core/invitation/invitation.routes').then((m) => m.INVITATION_ROUTES),
  },
  {
    path: '',
    canActivate: [requireTraveler],
    loadChildren: () => import('./core/shell/shell.routes').then((m) => m.SHELL_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
