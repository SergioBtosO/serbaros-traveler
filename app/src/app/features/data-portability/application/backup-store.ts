/** Motivo del snapshot (ADR-014: siempre antes de reemplazar; ADR-005: antes de migrar). */
export type BackupReason = 'pre-migration' | 'pre-import' | 'pre-restore' | 'manual';

export interface StoredBackup {
  readonly id: string;
  readonly createdAt: string;
  readonly reason: BackupReason;
  /** SHA-256 de `payload`, para comprobar la integridad al restaurar. */
  readonly checksum: string;
  readonly sizeBytes: number;
  /** Formato de `payload` (`serbaros-traveler-backup/5`). */
  readonly format: string;
  /** Resumen legible sin PII para la lista de respaldos, p. ej. «2 viajes». */
  readonly label: string;
  /** JSON del respaldo nativo v5 (con PII y adjuntos: es una copia local completa). */
  readonly payload: string;
}

export type BackupSummary = Omit<StoredBackup, 'payload'>;

/**
 * Puerto de salida: snapshots locales previos a importar, restaurar o migrar (hexagonal §4).
 * Adaptador previsto: `DexieBackupStore` sobre la tabla `backups` de `TravelerDb`.
 */
export abstract class BackupStore {
  abstract save(backup: StoredBackup): Promise<void>;
  abstract get(id: string): Promise<StoredBackup | null>;
  /** Más reciente primero, sin el payload. */
  abstract list(): Promise<readonly BackupSummary[]>;
  /** Borra un snapshot (solo la poda de retención, m8). */
  abstract delete(id: string): Promise<void>;
}
