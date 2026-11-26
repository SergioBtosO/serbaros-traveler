/**
 * Metadatos que lleva cada raíz persistida (ADR-019, TVA-006): preparados para sync sin implementarlo.
 * - `schemaVersion`: versión del formato del registro (la sube el mapper cuando cambia su forma).
 * - `version`: contador de escrituras; empieza en 1 y el repositorio lo sube en cada `save`. Sirve de
 *   control de concurrencia optimista entre pestañas (no hay last-write-wins, O2).
 */
export interface RootRecordMeta {
  readonly schemaVersion: number;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly createdBy?: string;
  readonly legacyId?: string;
}
