/**
 * Volcado de los datos de la versión anterior (D-30). Es una copia **completa y sin transformar** de
 * las claves legacy de `localStorage`, con la PII de los integrantes incluida, para que el PO cargue
 * los viajes del usuario con la importación de `/respaldo` (TV1-024). La importación lo reconoce y lo
 * lee con la misma prioridad que el legacy (v4 > v3/v2).
 */
export const LEGACY_DUMP_FORMAT = 'serbaros-traveler-legacy-dump';
export const LEGACY_DUMP_VERSION = 1;

/** Destinatario indicado por el PO para enviar el volcado (D-30). */
export const LEGACY_DUMP_RECIPIENT = 'sergio.barrientos@serbaros.com';

export interface LegacyDump {
  readonly format: typeof LEGACY_DUMP_FORMAT;
  readonly version: typeof LEGACY_DUMP_VERSION;
  readonly exportedAt: string;
  /** Valor crudo de cada clave legacy presente, tal cual estaba en `localStorage`. */
  readonly keys: Readonly<Record<string, string>>;
}

export function buildLegacyDump(
  values: Readonly<Record<string, string | null>>,
  exportedAt: string,
): LegacyDump {
  const keys: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) if (value !== null) keys[key] = value;
  return { format: LEGACY_DUMP_FORMAT, version: LEGACY_DUMP_VERSION, exportedAt, keys };
}

/** `traveler-datos-version-anterior-<AAAA-MM-DD>.json`. */
export const legacyDumpFileName = (exportedAt: string): string =>
  `traveler-datos-version-anterior-${exportedAt.slice(0, 10)}.json`;
