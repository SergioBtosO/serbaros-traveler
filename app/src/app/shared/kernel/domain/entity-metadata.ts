import type { Instant } from './time';

/**
 * Metadatos sincronizables de cada raíz persistida (TVA-006, ADR-019), sin implementar sync:
 * - `createdAt` y `updatedAt` son `Instant` UTC que llegan de `Clock`;
 * - `version` es un entero ≥ 1 que sube en 1 en cada escritura (la futura `baseVersion` de V2.x).
 *
 * No hay borrado lógico (tombstone) en V1: cambiaría la semántica local, porque todas las consultas
 * tendrían que filtrar los borrados, y no aporta nada hasta V2.x. Los borrados son físicos. La `baja`
 * de un integrante (D-16) es un estado de negocio, no un tombstone. `schemaVersion` es del adaptador.
 */
export interface EntityMetadata {
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly version: number;
}

/** Metadatos de una raíz recién creada: versión 1. */
export function newMetadata(at: Instant): EntityMetadata {
  return { createdAt: at, updatedAt: at, version: 1 };
}

/**
 * Registra una escritura: `updatedAt` pasa a `at` y `version` sube en 1. Los comandos del dominio no
 * tocan los metadatos; lo hace el caso de uso, una vez por transacción, antes de guardar.
 */
export function touch(metadata: EntityMetadata, at: Instant): EntityMetadata {
  return { createdAt: metadata.createdAt, updatedAt: at, version: metadata.version + 1 };
}

/** Comprueba unos metadatos rehidratados (migración, importación). */
export function isValidMetadata(metadata: EntityMetadata): boolean {
  return (
    Number.isSafeInteger(metadata.version) &&
    metadata.version >= 1 &&
    metadata.updatedAt >= metadata.createdAt
  );
}
