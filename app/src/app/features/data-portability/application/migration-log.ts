/** Registro de una migración aplicada (hexagonal §8.1 paso 7: idempotencia por checksum). */
export interface MigrationRecord {
  readonly id: string;
  /** `localStorage`: el conjunto de claves legacy leídas. */
  readonly sourceKey: string;
  /** SHA-256 de las claves leídas, en orden fijo (`LEGACY_KEY_ORDER`). */
  readonly checksum: string;
  readonly appliedAt: string;
  readonly backupId: string;
  readonly counts: Readonly<Record<string, number>>;
  /** `id nuevo → id legacy` de todo lo migrado (ADR-019), perfil incluido. */
  readonly idMap: Readonly<Record<string, string>>;
}

/**
 * Puerto de salida: historial de migraciones (lectura; la escritura va con los viajes en
 * `TripDataGateway.apply`, en la misma transacción). Adaptador previsto: `DexieMigrationLog` sobre la
 * tabla `migrations` de `TravelerDb`.
 */
export abstract class MigrationLog {
  abstract find(sourceKey: string, checksum: string): Promise<MigrationRecord | null>;
  abstract latest(): Promise<MigrationRecord | null>;
  /** Todos los registros, del más antiguo al más reciente. */
  abstract list(): Promise<readonly MigrationRecord[]>;
}
