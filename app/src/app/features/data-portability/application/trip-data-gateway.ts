import type { ExistingTripSummary, ImportWarning } from '../domain/import-plan';
import type { PortableProfile, PortableTrip } from '../domain/portable-trip';

/** Cambios de una importación, migración o restauración: se aplican **en una sola transacción**. */
export interface TripChanges {
  /** Viajes que se crean o se reemplazan (por `id`). */
  readonly put: readonly PortableTrip[];
  /** Ids de viajes V1 que se borran, con todo lo que cuelga de ellos. */
  readonly delete: readonly string[];
  /** Si es true, borra dentro de la transacción cualquier viaje existente fuera de `put` (m1). */
  readonly replaceAll?: boolean;
  /**
   * Ids de `MigrationRecord` que se borran en la misma transacción. Lo usa `RestoreBackup` al volver a
   * un snapshot anterior a una migración (M3). Desde D-30 V1 no escribe registros desde localStorage;
   * los escribirán S05/S06 al consumir el payload pendiente.
   */
  readonly revokeMigrations?: readonly string[];
  /** Perfil del Viajero que `RestoreBackup` restaura en la misma transacción (m9). */
  readonly restoreProfile?: PortableProfile;
}

/** Viajes ya ajustados a lo que V1 puede guardar, con los avisos de cada ajuste. */
export interface ConformedTrips {
  readonly trips: readonly PortableTrip[];
  readonly warnings: readonly ImportWarning[];
}

/**
 * Qué historial exporta `exportAll` (RN-10, M3):
 * - `complete` (por defecto): todo lo guardado, también el historial importado que «Borrar historial»
 *   oculta. Lo usan el respaldo de seguridad previo a importar y la verificación: así nunca se pierde
 *   historial legacy sin respaldo (AGENTS.md).
 * - `visible`: lo que se ve en el Resumen. Lo usa «Exportar respaldo», para que restaurarlo no
 *   devuelva lo borrado.
 */
export type ExportedActivity = 'complete' | 'visible';

/**
 * Cómo salen la portada y las fotos de V1 (D-46, M2): `reference` (por defecto), solo el `FileRef`;
 * `embedded`, además la imagen como data URL. «Exportar respaldo» con «incluir adjuntos» usa `embedded`; los respaldos locales,
 * `reference` (el blob sigue en el dispositivo).
 */
export type ExportedAttachments = 'reference' | 'embedded';

export interface ExportAllOptions {
  readonly activity?: ExportedActivity;
  readonly attachments?: ExportedAttachments;
  /** Si se indica, exporta solo los viajes con esos ids (evita leer blobs del resto). */
  readonly tripIds?: readonly string[];
}

/**
 * Puerto de salida hacia los viajes de V1 (ACL; hexagonal §4 lo llama `TripSnapshotStore`).
 * Traduce el modelo portable ↔ agregados `Trip`/`TripPlan` y lo demás que cuelga del viaje.
 * Es el único sitio que conoce el dominio de `trips` (vía su `public-api.ts`, DR-07).
 * Adaptador: `DexieTripDataGateway` (`ImportTrip`/`ImportTripPlan`/`DeleteTrip`, `legacyPayloads`,
 * dentro de `TransactionRunner.run(...)`). Dentro de la transacción solo se espera a repositorios.
 */
export abstract class TripDataGateway {
  abstract list(): Promise<readonly ExistingTripSummary[]>;
  /**
   * Snapshot completo de todos los viajes (con PII y adjuntos), para respaldos y exportación. Lleva las
   * secciones nativas `v1` y, en el payload, solo lo no consumido; con `complete`, también
   * `legacyConsumed` (adenda S05 de ADR-005).
   */
  abstract exportAll(options?: ExportAllOptions): Promise<readonly PortableTrip[]>;
  /**
   * Ajusta los viajes a las invariantes de V1 **sin escribir nada** (portable → Trip/TripPlan →
   * portable): importes a céntimos (ADR-018), paradas por nombre → `StopId` (C11), colores, enumerados…
   * Lo que se escribe y se verifica después es el resultado, así la verificación no da falsos fallos.
   */
  abstract conform(trips: readonly PortableTrip[]): Promise<ConformedTrips>;
  /** Todo o nada: si falla, no queda ningún cambio a medias. */
  abstract apply(changes: TripChanges): Promise<void>;
}
