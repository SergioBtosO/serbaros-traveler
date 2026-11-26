import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import type { ParsedSource } from '../domain/import-plan';
import type { LegacyStorageSnapshot } from './legacy-storage-reader';

/**
 * Puerto del ACL legacy (ADR-005): valida y normaliza cualquier formato reconocido al modelo
 * portable. Adaptador: `JsonLegacyFormatReader` (`infrastructure/legacy-format`).
 * `now` es el instante para los `createdAt` que falten (lo da `Clock`).
 */
export abstract class LegacyFormatReader {
  /** Archivo importado: export unificado v4, multi-viaje v4, un viaje v3 o respaldo nativo v5. */
  abstract parseFile(text: string, now: string): Result<ParsedSource, DomainError>;
  /**
   * Claves de `localStorage`, con la misma prioridad que `loadAppStore` (l. 5683–5712): v4 si tiene
   * viajes; si no, v3 o v2 si tienen datos. `null` si no hay nada que migrar (ni viajes ni perfil).
   *
   * Si la clave v4 existe pero no se puede leer (JSON truncado o sin `trips[]`), devuelve una fuente
   * `blocked` con el aviso `LEGACY_V4_UNREADABLE` y **no** lee v3/v2, salvo que el usuario lo elija
   * con `useOlderFormats` (M2).
   */
  abstract parseStorage(
    snapshot: LegacyStorageSnapshot,
    now: string,
    options?: { readonly useOlderFormats?: boolean },
  ): ParsedSource | null;
}
