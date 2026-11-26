import type { TripId } from '@/shared/kernel/domain/ids';
import type { Trip } from '../domain/trip';

/**
 * Puerto de salida de la raíz Trip (hexagonal-architecture §4). Adaptador V1: DexieTripRepository.
 * Futuro: ApiTripRepository (V2). Contrato en `testing/trip-repository.contract.ts`.
 */
export abstract class TripRepository {
  abstract get(id: TripId): Promise<Trip | null>;
  /** Del modificado más recientemente al más antiguo. Un registro ilegible se omite, no rompe la lista. */
  abstract list(): Promise<readonly Trip[]>;
  /**
   * Guarda con control optimista (O2): lo guardado debe ser la versión anterior (`meta.version − 1`),
   * o no existir si `meta.version` es 1. Si no, lanza `ConcurrencyConflictError` y no escribe nada.
   */
  abstract save(trip: Trip): Promise<void>;
  /** Borrado físico (ADR-019: sin tombstones en V1). Idempotente. */
  abstract delete(id: TripId): Promise<void>;
}
