import type { ExistingTripSummary } from '../domain/import-plan';
import type { PortableTrip } from '../domain/portable-trip';
import type { MigrationRecord } from './migration-log';

/** Cambios de una importación, migración o restauración: se aplican **en una sola transacción**. */
export interface TripChanges {
  /** Viajes que se crean o se reemplazan (por `id`). */
  readonly put: readonly PortableTrip[];
  /** Ids de viajes V1 que se borran, con todo lo que cuelga de ellos. */
  readonly delete: readonly string[];
  /**
   * Registro de migración que se guarda **en la misma transacción** que los viajes (idempotencia:
   * si falla la escritura, no queda registro y se puede reintentar).
   */
  readonly migration?: MigrationRecord;
  /**
   * Ids de `MigrationRecord` que se borran en la misma transacción. Lo usa `RestoreBackup` al volver a
   * un snapshot previo a una migración: si el registro quedara, la fuente no se podría volver a
   * migrar (M3).
   */
  readonly revokeMigrations?: readonly string[];
}

/**
 * Puerto de salida hacia los viajes de V1 (ACL; hexagonal §4 lo llama `TripSnapshotStore`).
 * Traduce el modelo portable ↔ agregados `Trip`/`TripPlan` y lo demás que cuelga del viaje.
 * Es el único sitio que conoce el dominio de `trips` (vía su `public-api.ts`, DR-07).
 * Adaptador previsto (segundo PR): `ImportTrip`/`ImportTripPlan`/`DeleteTrip` de las public-api de
 * trips y planning y la tabla `migrations`, dentro de `TransactionRunner.run(...)`. Los checksums
 * se calculan antes: dentro de la transacción solo se espera a repositorios.
 */
export abstract class TripDataGateway {
  abstract list(): Promise<readonly ExistingTripSummary[]>;
  /** Snapshot completo de todos los viajes (con PII y adjuntos), para respaldos y exportación. */
  abstract exportAll(): Promise<readonly PortableTrip[]>;
  /** Todo o nada: si falla, no queda ningún cambio a medias. */
  abstract apply(changes: TripChanges): Promise<void>;
}
