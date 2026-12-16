import { domainError } from '@/shared/kernel/domain/domain-error';

/** Errores esperados de data-portability (códigos estables que traduce la presentación). */
export const PORTABILITY_ERRORS = {
  jsonInvalid: () => domainError('IMPORT_JSON_INVALID', 'Archivo JSON no válido'),
  formatUnknown: () => domainError('IMPORT_FORMAT_UNKNOWN', 'Formato JSON no reconocido'),
  versionUnsupported: (v: unknown) =>
    domainError('IMPORT_VERSION_UNSUPPORTED', `Versión de respaldo no soportada: ${String(v)}`),
  legacyV4Unreadable: () =>
    domainError(
      'IMPORT_LEGACY_V4_UNREADABLE',
      'Los datos de la versión anterior (v4) están dañados y no hay datos alternativos',
    ),
  storageUnavailable: (cause: unknown) =>
    domainError(
      'PORTABILITY_STORAGE_UNAVAILABLE',
      `Almacenamiento no disponible: ${describe(cause)}`,
    ),
  backupFailed: (cause: unknown) =>
    domainError('BACKUP_NOT_SAVED', `No se pudo guardar el respaldo previo: ${describe(cause)}`),
  quotaExceeded: () =>
    domainError(
      'IMPORT_QUOTA_EXCEEDED',
      'No queda espacio en el navegador para los datos importados; no se ha cambiado nada',
    ),
  writeFailed: (cause: unknown) =>
    domainError('IMPORT_NOT_PERSISTED', `No se pudieron guardar los datos: ${describe(cause)}`),
  verificationFailed: (detail: string) =>
    domainError('IMPORT_VERIFICATION_FAILED', `La verificación posterior falló: ${detail}`),
  backupNotFound: (id: string) => domainError('BACKUP_NOT_FOUND', `No existe el respaldo ${id}`),
  backupCorrupt: (id: string) =>
    domainError('BACKUP_CORRUPT', `El respaldo ${id} no supera la comprobación de integridad`),
  exportNoTripsSelected: () =>
    domainError('EXPORT_NO_TRIPS_SELECTED', 'No hay viajes seleccionados para exportar'),
  exportFailed: (cause: unknown) =>
    domainError('EXPORT_FAILED', `No se pudo exportar: ${describe(cause)}`),
};

/** Solo el nombre del error, nunca el payload (hexagonal §11: sin PII en los mensajes). */
function describe(cause: unknown): string {
  return cause instanceof Error ? cause.name : typeof cause;
}
