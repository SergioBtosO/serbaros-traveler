import type { EnvironmentProviders, Provider } from '@angular/core';
import { provideTripAccess } from '@/features/access/access.providers';
import { withAgendaAccount } from '@/features/agenda/agenda-account.providers';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { withBookingsAccount } from '@/features/bookings/bookings-account.providers';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { withFinanceAccount } from '@/features/finance/finance-account.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { provideNotificationsFeature } from '@/features/notifications/notifications.providers';
import { withPlanningAccount } from '@/features/planning/planning-account.providers';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileShellIntegration } from '@/features/profile/profile-shell.providers';
import { provideReportingFeature } from '@/features/reporting/reporting.providers';
import { withTripsAccount } from '@/features/trips/trips-account.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { provideAccountApi } from '@/shared/infrastructure/http/account-api.providers';

export type RouteProviders = (Provider | EnvironmentProviders)[];

/**
 * Features que solo necesita el shell (S03–S06). Van en el inyector de esta ruta, que se carga con
 * `import()` diferido: así no entran en el bundle inicial (ADR-023, segunda opinión S03, M1).
 * En la raíz se quedan el kernel, profile (guard requireTraveler y tema antes del primer pintado) y
 * el aviso O4 (LocalStoreStatus).
 */
export const SHELL_FEATURE_PROVIDERS: RouteProviders = [
  // Viajes de la cuenta (TV2-020): cada viaje se atiende donde vive. Sin sesión, todo es del dispositivo.
  provideAccountApi(),
  provideTripsFeature(withTripsAccount),
  provideTripAccess(),
  provideProfileShellIntegration(),
  providePlanningFeature(withPlanningAccount),
  provideBookingsFeature(withBookingsAccount),
  provideAgendaFeature(withAgendaAccount),
  provideFinanceFeature(withFinanceAccount),
  providePendingTripPayloads(),
  provideReportingFeature(),
  provideNotificationsFeature(),
];
