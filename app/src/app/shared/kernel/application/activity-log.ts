import type { ActivityEntry, ActivityNote } from '../domain/activity';
import type { Instant } from '../domain/time';

/**
 * Puerto de salida de la bitácora del viaje (RN-10, hexagonal §5 `ActivityRecorder`). Lo escriben
 * los servicios de aplicación (`PlanEditor`, `TripEditor`) tras guardar cada cambio; no es un evento de
 * dominio (domain-model §5). Adaptador V1: `DexieActivityLog`, tabla `activity`, con el historial
 * legacy importado.
 */
export abstract class ActivityLog {
  /** Anota un cambio. Conserva las 50 más recientes del viaje (RN-10). */
  abstract record(tripId: string, note: ActivityNote): Promise<void>;
  /** Todas las entradas, de la más reciente a la más antigua: las de V1 y las importadas. */
  abstract list(tripId: string): Promise<readonly ActivityEntry[]>;
  /** Solo las escritas en V1 (el respaldo las exporta junto a las importadas). */
  abstract recorded(tripId: string): Promise<readonly ActivityEntry[]>;
  /**
   * Momento del último «Borrar historial» del viaje, o `null`. `list()` oculta el historial importado
   * hasta ese momento; el respaldo aplica el mismo corte para no devolverlo al restaurar.
   */
  abstract clearedAt(tripId: string): Promise<Instant | null>;
  /** «Borrar historial» (la UI lo confirma antes, D-21). */
  abstract clear(tripId: string): Promise<void>;
}

/** Bitácora que no guarda nada: la usan los tests y los composites sin persistencia. */
export class NoActivityLog extends ActivityLog {
  async record(): Promise<void> {
    // Sin bitácora.
  }
  async list(): Promise<readonly ActivityEntry[]> {
    return [];
  }
  async recorded(): Promise<readonly ActivityEntry[]> {
    return [];
  }
  async clearedAt(): Promise<Instant | null> {
    return null;
  }
  async clear(): Promise<void> {
    // Sin bitácora.
  }
}
