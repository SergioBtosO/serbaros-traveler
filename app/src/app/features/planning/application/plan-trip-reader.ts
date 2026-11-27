import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Puerto de salida: lo que planning necesita del viaje (Trip Management) para crear su plan. Lo
 * implementa un ACL sobre `trips/public-api.ts` (DR-07). Devuelve `null` si el viaje no existe.
 */
export abstract class PlanTripReader {
  abstract baseCurrency(tripId: TripId): Promise<Currency | null>;
}
