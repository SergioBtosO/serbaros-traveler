import { FILE_MIME_TYPES, type FileMimeType } from '@/shared/kernel/domain/file-ref';
import type { AgendaEntryId, BookingItemId, StopId } from '@/shared/kernel/domain/ids';
import type { ScheduleItemKey } from '../domain/schedule-item-key';
import type { AgendaRoute } from './agenda-readers';

/** Correspondencias para traducir las claves legacy de `agenda.meta` (B1). */
export interface LegacyKeyContext {
  /** Ruta de agenda del viaje en el momento de consumir. */
  readonly route: AgendaRoute | null;
  /** `id legacy → ids nuevos` (invertido del `idMap` del `MigrationRecord`). */
  readonly stopsByLegacyId: ReadonlyMap<string, readonly string[]>;
  readonly bookingItemsByLegacyId: ReadonlyMap<string, BookingItemId>;
  readonly entriesByLegacyId: ReadonlyMap<string, AgendaEntryId>;
}

/** Invierte `id nuevo → id legacy`: un id legacy puede tener varios nuevos (rutas duplicadas). */
export function invertIdMap(
  idMap: Readonly<Record<string, string>>,
): ReadonlyMap<string, readonly string[]> {
  const inverse = new Map<string, string[]>();
  for (const [next, legacy] of Object.entries(idMap)) {
    inverse.set(legacy, [...(inverse.get(legacy) ?? []), next]);
  }
  return inverse;
}

/**
 * Traduce una clave legacy (`leg_<stopId>`, `hotel_<stopId>_<n>`, `bk_<itemId>`, `ent_<entryId>`,
 * legacy l. 12346-12473) a `ScheduleItemKey`. Las paradas se buscan en la ruta de agenda, que es la que
 * el legacy enseñaba en la agenda. `null` si no se puede casar: la experiencia no se pierde, porque el
 * payload legacy no se borra.
 */
export function legacyKeyToScheduleKey(
  legacyKey: string,
  context: LegacyKeyContext,
): ScheduleItemKey | null {
  const stopInRoute = (legacyStopId: string): StopId | null => {
    const route = context.route;
    if (!route) return null;
    const candidates = context.stopsByLegacyId.get(legacyStopId) ?? [];
    return route.stops.find((s) => candidates.includes(s.id))?.id ?? null;
  };
  const hotel = /^hotel_(.+)_(\d+)$/.exec(legacyKey);
  if (hotel) {
    const stopId = stopInRoute(hotel[1]!);
    return stopId && context.route
      ? { kind: 'night', routeId: context.route.routeId, stopId, nightIndex: Number(hotel[2]) }
      : null;
  }
  const leg = /^leg_(.+)$/.exec(legacyKey);
  if (leg) {
    const stopId = stopInRoute(leg[1]!);
    return stopId && context.route ? { kind: 'leg', routeId: context.route.routeId, stopId } : null;
  }
  const booking = /^bk_(.+)$/.exec(legacyKey);
  if (booking) {
    const bookingItemId = context.bookingItemsByLegacyId.get(booking[1]!);
    return bookingItemId ? { kind: 'booking', bookingItemId } : null;
  }
  const entry = /^ent_(.+)$/.exec(legacyKey);
  if (entry) {
    const entryId = context.entriesByLegacyId.get(entry[1]!);
    return entryId ? { kind: 'entry', entryId } : null;
  }
  return null;
}

/** Foto legacy (data URL base64) a binario. `null` si no es una imagen admitida o está corrupta. */
export function decodeLegacyPhoto(dataUrl: string): { mimeType: FileMimeType; blob: Blob } | null {
  const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1]!.toLowerCase();
  if (
    !(FILE_MIME_TYPES as readonly string[]).includes(mimeType) ||
    !mimeType.startsWith('image/')
  ) {
    return null;
  }
  try {
    const binary = atob(match[2]!.replace(/\s/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mimeType: mimeType as FileMimeType, blob: new Blob([bytes], { type: mimeType }) };
  } catch {
    return null;
  }
}

/** Huella corta y estable del payload (FNV-1a de 32 bits), para el `checksum` del registro. */
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value) ?? '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
