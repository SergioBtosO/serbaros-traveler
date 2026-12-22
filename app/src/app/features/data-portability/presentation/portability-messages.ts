import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { ImportWarningCode, SourceFormat } from '../domain/import-plan';

/** Textos de la UI para los códigos estables de data-portability (hexagonal §11). */
const ERRORS: Readonly<Record<string, string>> = {
  IMPORT_FILE_TOO_LARGE: 'El archivo supera 50 MB.',
  IMPORT_FILE_INVALID: 'No se pudo leer el archivo.',
  IMPORT_JSON_INVALID: 'Archivo JSON no válido.',
  IMPORT_FORMAT_UNKNOWN: 'Formato JSON no reconocido.',
  IMPORT_VERSION_UNSUPPORTED: 'Este respaldo es de una versión que esta app no conoce.',
  IMPORT_LEGACY_V4_UNREADABLE:
    'Los datos de la versión anterior (v4) están dañados y no hay datos alternativos (v3/v2).',
  IMPORT_NOTHING_TO_IMPORT: 'El archivo no contiene viajes.',
  IMPORT_REPLACE_NOT_CONFIRMED: 'Para reemplazar todo tienes que confirmarlo.',
  IMPORT_NOT_A_CONFLICT: 'Ese viaje no coincide con ninguno guardado.',
  IMPORT_UNKNOWN_TRIP: 'Ese viaje no está en el archivo.',
  IMPORT_NOT_PERSISTED: 'No se pudieron guardar los datos. No se ha cambiado nada.',
  IMPORT_QUOTA_EXCEEDED:
    'No queda espacio en este navegador para importar el archivo con sus portadas, fotos y ' +
    'recibos. No se ha cambiado nada.',
  IMPORT_VERIFICATION_FAILED: 'La comprobación posterior falló. Restaura el respaldo previo.',
  BACKUP_NOT_SAVED: 'No se pudo guardar el respaldo previo, así que no se ha cambiado nada.',
  BACKUP_NOT_FOUND: 'Ese respaldo ya no existe.',
  BACKUP_CORRUPT: 'Ese respaldo está dañado y no se puede restaurar.',
  RESTORE_NOT_CONFIRMED: 'Para restaurar tienes que confirmarlo.',
  EXPORT_NO_TRIPS_SELECTED: 'Selecciona al menos un viaje para exportar.',
  EXPORT_FAILED: 'No se pudo exportar el respaldo.',
  LEGACY_EXPORT_NOT_CONFIRMED: 'Para descargar los datos tienes que aceptar el aviso.',
  LEGACY_DATA_NOT_FOUND: 'No hay datos de la versión anterior en este navegador.',
  LEGACY_ERASE_NOT_CONFIRMED: 'Para borrar los datos antiguos tienes que confirmarlo.',
  LEGACY_ERASE_WITHOUT_EXPORT: 'Descarga antes el volcado de tus datos para poder borrarlos.',
  LEGACY_ERASE_FAILED: 'No se pudieron borrar los datos antiguos.',
  START_FRESH_NOT_CONFIRMED: 'Para empezar de cero tienes que confirmarlo.',
  ERASE_NOT_CONFIRMED: 'Para borrar todos los datos tienes que confirmarlo.',
  ERASE_FAILED: 'No se pudieron borrar los datos.',
  PORTABILITY_STORAGE_UNAVAILABLE: 'El almacenamiento del navegador no está disponible.',
};

/**
 * m8: falta cuota y no hay adjuntos que quitar (el archivo no trae, o ya se intentó sin ellos): el texto
 * no ofrece una salida que no existe.
 */
export const QUOTA_WITHOUT_ATTACHMENTS =
  'No queda espacio en este navegador para importar el archivo. No se ha cambiado nada: libera ' +
  'espacio (exporta un respaldo y borra viajes o adjuntos que no necesites) y vuelve a intentarlo.';

export function portabilityErrorMessage(error: DomainError): string {
  return ERRORS[error.code] ?? 'Algo ha fallado. No se ha cambiado nada.';
}

export const WARNING_TEXT: Readonly<Record<ImportWarningCode, string>> = {
  UNKNOWN_FIELDS_DROPPED: 'Se han ignorado campos que esta app no conoce.',
  VALUE_DEFAULTED: 'Algunos valores no válidos se han sustituido por el valor por defecto.',
  ROUTES_TRUNCATED: 'Un viaje tenía más de 3 rutas: se conservan las 3 primeras.',
  ROUTES_MISSING: 'Un viaje no tenía rutas: se ha creado «Ruta 1» con sus paradas.',
  AGENDA_ROUTE_INVALID: 'La ruta de agenda no existía: se usa la primera ruta.',
  MISSING_ID_GENERATED: 'Algunos elementos no tenían identificador y se les ha asignado uno.',
  V30_ORIGINS_MIGRATED: 'Los grupos «Origen» antiguos se han convertido en orígenes del viaje.',
  ORPHAN_REFERENCE: 'Hay referencias a integrantes o paradas que ya no existen: se conservan.',
  AMBIGUOUS_STOP_NAME:
    'Hay paradas con el mismo nombre: los integrantes se unen o se separan en la primera.',
  AMOUNT_ROUNDED: 'Algunos importes se han redondeado a céntimos.',
  STOP_NOT_FOUND: 'Algunas ciudades de unión o separación no están en la ruta de agenda.',
  ATTACHMENT_DROPPED:
    'Algunas imágenes o recibos no son válidos, superan el límite o no están en este dispositivo, y no se importan.',
  INVALID_RECORD_SKIPPED: 'Algunas reservas o entradas de agenda no eran válidas y se han omitido.',
  URL_DROPPED: 'Algunos enlaces no eran http(s) y se han quitado.',
  INVALID_TRIP_SKIPPED: 'Algún viaje no tenía un formato válido y se ha omitido.',
  STOP_WITHOUT_COORDINATES: 'Algunas paradas no tenían coordenadas y se han omitido.',
  LEGACY_V3_IGNORED_IN_UNIFIED:
    'Se usan los viajes del respaldo; los campos de la versión 3 se ignoran.',
  LEGACY_V3_NOT_READ:
    'Hay datos de una versión aún más antigua que no se migran (posibles duplicados).',
  LEGACY_V4_UNREADABLE: 'Los datos de la versión anterior (v4) están dañados y no se pueden leer.',
  UNSAFE_KEY_DROPPED: 'Se han descartado claves no válidas del archivo.',
  PROFILE_INVALID: 'El perfil antiguo no tenía nombre y no se migra.',
  PROFILE_KEPT_V1: 'Se conserva tu perfil actual y los viajes se vinculan a él.',
  POSSIBLE_DUPLICATE_TITLE: 'Ya tienes un viaje con el mismo título (no se sobrescribe).',
  ALREADY_IMPORTED: 'Este viaje ya se importó o migró antes.',
  PERSONAL_DATA_ABSENT:
    'El respaldo no incluye datos personales: los integrantes llegan sin ellos.',
};

export const FORMAT_TEXT: Readonly<Record<SourceFormat, string>> = {
  'multitrip-v4': 'Datos de la versión anterior (v4)',
  'saved-map-v3': 'Mapa guardado antiguo (v3)',
  'saved-map-v2': 'Mapa guardado antiguo (v2)',
  'unified-export-v4': 'Respaldo JSON de la versión anterior',
  'single-trip-v3': 'Respaldo de un viaje',
  'native-v5': 'Respaldo de Traveler',
  'native-v6': 'Respaldo de Traveler',
  'legacy-dump': 'Datos exportados de la versión anterior',
};
