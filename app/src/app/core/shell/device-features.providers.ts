import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { onlyServices } from '@/shared/infrastructure/provider-decorator';
import type { RouteProviders } from './shell-features.providers';

/**
 * Las features leyendo y escribiendo **siempre en este dispositivo**, para el inyector de una ruta. Un
 * viaje subido (TV2-023) está a la vez aquí y en la cuenta, con el mismo id. En el shell gana la cuenta,
 * pero el respaldo, restaurar y preparar una subida van del original: restaurar encima no puede borrar el
 * viaje de la cuenta ni pedir nada a la red dentro de una transacción.
 */
export const DEVICE_FEATURE_PROVIDERS: RouteProviders = [
  provideTripsFeature(onlyServices),
  providePlanningFeature(onlyServices),
  provideBookingsFeature(onlyServices),
  provideAgendaFeature(onlyServices),
  provideFinanceFeature(onlyServices),
  providePendingTripPayloads(),
];
