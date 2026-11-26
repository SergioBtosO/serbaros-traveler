import type { EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { LegacyId } from '@/shared/kernel/domain/ids';

/**
 * Forma persistida de los metadatos de una raíz (TVA-006, ADR-019). No define reglas propias: la
 * fuente de verdad es el kernel de dominio.
 * - `createdAt`, `updatedAt` y `version` son exactamente `EntityMetadata` (`shared/kernel/domain`):
 *   `version` empieza en 1 y la sube `touch()` en el caso de uso; el repositorio la usa para el
 *   control optimista (O2), sin last-write-wins.
 * - `legacyId` es el `LegacyId` del kernel: solo traza de la migración, nunca clave.
 * - `schemaVersion` es lo único del adaptador (así lo dice `entity-metadata.ts`): versión del formato
 *   de `data`, que sube con un `upgrade` de TravelerDb.
 * Sin tombstones: en V1 los borrados son físicos (ADR-019); llegarán en V2.x desde el kernel.
 */
export interface RootRecordMeta extends EntityMetadata {
  readonly schemaVersion: number;
  readonly legacyId?: LegacyId;
}
