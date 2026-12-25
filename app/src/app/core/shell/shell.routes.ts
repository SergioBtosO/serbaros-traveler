import { inject } from '@angular/core';
import type { CanActivateFn, Routes } from '@angular/router';
import { NOTIFICATIONS_ROUTES } from '@/features/notifications/notifications.routes';
import { PROFILE_ROUTES } from '@/features/profile/profile.routes';
import { injectPendingName } from '@/features/profile/profile-shell.providers';
import { DASHBOARD_ROUTES, REPORT_ROUTES } from '@/features/reporting/reporting.routes';
import { NEW_TRIP_REDIRECT_ROUTES, TRIP_MODAL_ROUTES } from '@/features/trips/trips.routes';
import { TRIP_WORKSPACE_ROUTES } from '../trip-workspace/trip-workspace.routes';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import ShellComponent from './shell.component';
import { DEVICE_FEATURE_PROVIDERS } from './device-features.providers';
import { SHELL_FEATURE_PROVIDERS, type RouteProviders } from './shell-features.providers';

export { SHELL_FEATURE_PROVIDERS };

/**
 * Antes de la primera pantalla: ningún original ya subido puede verse como editable (TV2-023) y el nombre
 * escrito al estrenar la cuenta llega al Viajero y a sus viajes, en ese orden.
 */
const prepareShell: CanActivateFn = async () => {
  const uploads = inject(UploadedTrips, { optional: true });
  const applyPendingName = injectPendingName();
  await uploads?.load().catch(() => undefined);
  await applyPendingName().catch(() => undefined);
  return true;
};

/**
 * Rutas del shell con sus features. `providers` permite a los tests añadir dobles al final (el
 * último proveedor de un token gana en el mismo inyector).
 */
export function shellRoutes(providers: RouteProviders = SHELL_FEATURE_PROVIDERS): Routes {
  return [
    {
      path: '',
      component: ShellComponent,
      providers,
      canActivate: [prepareShell],
      children: [
        ...NEW_TRIP_REDIRECT_ROUTES,
        ...DASHBOARD_ROUTES,
        ...TRIP_WORKSPACE_ROUTES,
        ...REPORT_ROUTES,
        ...NOTIFICATIONS_ROUTES,
        ...PROFILE_ROUTES,
        {
          path: 'respaldo',
          providers: DEVICE_FEATURE_PROVIDERS,
          loadChildren: () =>
            import('@/features/data-portability/data-portability.routes').then(
              (m) => m.DATA_PORTABILITY_ROUTES,
            ),
        },
        {
          path: 'subir/:tripId',
          loadChildren: () =>
            import('./trip-upload.routes').then((m) => m.TRIP_UPLOAD_SHELL_ROUTES),
        },
        ...TRIP_MODAL_ROUTES,
      ],
    },
  ];
}

export const SHELL_ROUTES: Routes = shellRoutes();
