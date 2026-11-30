import type { EnvironmentProviders, Provider } from '@angular/core';
import type { Routes } from '@angular/router';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { provideNotificationsFeature } from '@/features/notifications/notifications.providers';
import { NOTIFICATIONS_ROUTES } from '@/features/notifications/notifications.routes';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileShellIntegration } from '@/features/profile/profile-shell.providers';
import { PROFILE_ROUTES } from '@/features/profile/profile.routes';
import { provideReportingFeature } from '@/features/reporting/reporting.providers';
import { DASHBOARD_ROUTES, REPORT_ROUTES } from '@/features/reporting/reporting.routes';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { NEW_TRIP_REDIRECT_ROUTES, TRIP_MODAL_ROUTES } from '@/features/trips/trips.routes';
import { TRIP_WORKSPACE_ROUTES } from '../trip-workspace/trip-workspace.routes';
import ShellComponent from './shell.component';

type RouteProviders = (Provider | EnvironmentProviders)[];

/**
 * Features que solo necesita el shell (S03–S06). Van en el inyector de esta ruta, que se carga con
 * `import()` diferido: así no entran en el bundle inicial (ADR-023, segunda opinión S03, M1).
 * En la raíz se quedan el kernel, profile (guard requireTraveler y tema antes del primer pintado) y
 * el aviso O4 (LocalStoreStatus).
 */
export const SHELL_FEATURE_PROVIDERS: RouteProviders = [
  provideTripsFeature(),
  provideProfileShellIntegration(),
  providePlanningFeature(),
  provideBookingsFeature(),
  provideAgendaFeature(),
  provideFinanceFeature(),
  providePendingTripPayloads(),
  provideReportingFeature(),
  provideNotificationsFeature(),
];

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
