import type { TripId } from '@/shared/kernel/domain/ids';
import type { TripPlan } from '../domain/trip-plan';

/**
 * Puerto de salida de la raíz TripPlan (uno por viaje, id = `tripId`). Adaptador V1:
 * DexieTripPlanRepository. Mismo contrato que TripRepository: control optimista por `meta.version`.
 */
export abstract class TripPlanRepository {
  abstract get(tripId: TripId): Promise<TripPlan | null>;
  /** Planes de varios viajes; los que no existen o son ilegibles no aparecen. */
  abstract getMany(tripIds: readonly TripId[]): Promise<readonly TripPlan[]>;
  /** Lanza `ConcurrencyConflictError` si lo guardado no es `meta.version − 1` (O2). */
  abstract save(plan: TripPlan): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(tripId: TripId): Promise<void>;
}
