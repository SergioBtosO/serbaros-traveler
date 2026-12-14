/**
 * Vocabulario de Booking (domain-model §4.3). Solo tipos y listas cerradas: las reglas (puerta,
 * sincronización con la ruta, participantes) llegan en la fase 2 de S05 (TV1-031/032).
 */

/** Categorías de partida (legacy `lodging | transport | activities | food | other`, l. 4470-4476). */
export const BOOKING_CATEGORIES = ['lodging', 'transport', 'activities', 'food', 'other'] as const;
export type BookingCategory = (typeof BOOKING_CATEGORIES)[number];

/** Estado de una partida. Ciclo del legacy: pendiente → reservado → pagado → pendiente (l. 9889). */
export const BOOKING_STATUSES = ['pending', 'reserved', 'paid'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Naturaleza de la partida: gasto (por defecto) o ingreso / devolución. */
export const BOOKING_DIRECTIONS = ['expense', 'income'] as const;
export type BookingDirection = (typeof BOOKING_DIRECTIONS)[number];

/**
 * Clave de generación de una partida desde la ruta (legacy `sourceId`). `RouteToBookingSync` es
 * idempotente por `[tripId+sourceKey]` (RN-40): solo añade las claves que faltan.
 * Formatos del legacy (l. 9513-9575, 13788-13791): `lodging_<stopId>`, `transport_<prevId>_<currId>`,
 * `ownleg_arr_…` y `ownleg_dep_…`. En V1 los ids son los nuevos (UUID) tras el `idMap`.
 */
export type BookingSourceKey = string & { readonly __brand: 'BookingSourceKey' };
