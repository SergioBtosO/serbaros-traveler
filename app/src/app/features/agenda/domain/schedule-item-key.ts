import type { AgendaEntryId, BookingItemId, RouteId, StopId } from '@/shared/kernel/domain/ids';

/**
 * Identidad estable de un elemento del calendario (domain-model §4.4). Es la clave de `Experience`
 * (hecho, nota, reseña y foto) en la tabla `experiences` (`[tripId+itemKey]`). El calendario es
 * derivado y no se guarda; solo se guardan las experiencias.
 * Legacy (`agenda.meta`): `leg_<stopId>`, `hotel_<stopId>_<n>`, `bk_<itemId>`, `ent_<entryId>`. V1
 * añade la ruta a trayectos y noches para que cambiar la ruta de agenda no mezcle experiencias.
 */
export type ScheduleItemKey =
  | { readonly kind: 'leg'; readonly routeId: RouteId; readonly stopId: StopId }
  | {
      readonly kind: 'night';
      readonly routeId: RouteId;
      readonly stopId: StopId;
      readonly nightIndex: number;
    }
  | { readonly kind: 'booking'; readonly bookingItemId: BookingItemId }
  | { readonly kind: 'entry'; readonly entryId: AgendaEntryId };

/** Forma serializada de `ScheduleItemKey` en IndexedDB (`ExperienceRecord.itemKey`). */
export function serializeScheduleItemKey(key: ScheduleItemKey): string {
  switch (key.kind) {
    case 'leg':
      return `leg:${key.routeId}:${key.stopId}`;
    case 'night':
      return `night:${key.routeId}:${key.stopId}:${key.nightIndex}`;
    case 'booking':
      return `booking:${key.bookingItemId}`;
    case 'entry':
      return `entry:${key.entryId}`;
  }
}

/** Inversa de `serializeScheduleItemKey`. `null` si el texto no es una clave válida. */
export function parseScheduleItemKey(value: string): ScheduleItemKey | null {
  const [kind, a, b, c, ...rest] = value.split(':');
  if (rest.length > 0 || !a) return null;
  if (kind === 'leg' && b && c === undefined) {
    return { kind, routeId: a as RouteId, stopId: b as StopId };
  }
  if (kind === 'night' && b && c !== undefined && /^\d+$/.test(c)) {
    return { kind, routeId: a as RouteId, stopId: b as StopId, nightIndex: Number(c) };
  }
  if (kind === 'booking' && b === undefined) return { kind, bookingItemId: a as BookingItemId };
  if (kind === 'entry' && b === undefined) return { kind, entryId: a as AgendaEntryId };
  return null;
}
