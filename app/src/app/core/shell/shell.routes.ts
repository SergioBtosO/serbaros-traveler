import type { Routes } from '@angular/router';
import { NOTIFICATIONS_ROUTES } from '@/features/notifications/notifications.routes';
import { PROFILE_ROUTES } from '@/features/profile/profile.routes';
import { DASHBOARD_ROUTES, REPORT_ROUTES } from '@/features/reporting/reporting.routes';
import { NEW_TRIP_REDIRECT_ROUTES, TRIP_MODAL_ROUTES } from '@/features/trips/trips.routes';
import { TRIP_WORKSPACE_ROUTES } from '../trip-workspace/trip-workspace.routes';
import ShellComponent from './shell.component';
import { SHELL_FEATURE_PROVIDERS, type RouteProviders } from './shell-features.providers';

export { SHELL_FEATURE_PROVIDERS };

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
      children: [
        ...NEW_TRIP_REDIRECT_ROUTES,
        ...DASHBOARD_ROUTES,
        ...TRIP_WORKSPACE_ROUTES,
        ...REPORT_ROUTES,
        ...NOTIFICATIONS_ROUTES,
        ...PROFILE_ROUTES,
        {
          path: 'respaldo',
          loadChildren: () =>
            import('@/features/data-portability/data-portability.routes').then(
              (m) => m.DATA_PORTABILITY_ROUTES,
            ),
        },
        ...TRIP_MODAL_ROUTES,
      ],
    },
  ];
}

export const SHELL_ROUTES: Routes = shellRoutes();
