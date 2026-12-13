import type { BookingItemId } from '@/shared/kernel/domain/ids';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { BookingItem } from './booking-item';
import { parseSourceKey } from './booking-people';
import type { BookingRouteStop } from './route-to-booking-sync';

export interface DestinationLeg {
  readonly from: BookingRouteStop;
  readonly items: readonly BookingItem[];
}

/** Bloque de «Por destino» (P20): el tramo que llega a la parada (si está conectado) y la parada. */
export interface DestinationGroup {
  readonly stop: BookingRouteStop;
  readonly leg: DestinationLeg | null;
  readonly items: readonly BookingItem[];
}

const mentions = (item: BookingItem, name: string): boolean =>
  normalizeForComparison(`${item.location} ${item.title}`).includes(normalizeForComparison(name));

/** Sin clave ni parada: solo se cruza por el nombre (fallback legacy, l. 9998-10189). */
const unlinked = (item: BookingItem): boolean =>
  !item.routeStopRef && !parseSourceKey(item.sourceKey);

/**
 * Agrupa las partidas por la ruta de agenda (legacy `findReservationsForLeg/Stop`): el transporte va
 * en su tramo por clave o, sin vínculo, si cita las dos paradas; el resto va en su parada por clave o
 * parada y, sin vínculo, si cita el nombre de la ciudad.
 */
export function groupByDestination(
  stops: readonly BookingRouteStop[],
  items: readonly BookingItem[],
): DestinationGroup[] {
  return stops.map((stop, index) => {
    const prev = index > 0 ? stops[index - 1] : undefined;
    const leg =
      prev && stop.connectedFromPrev
        ? {
            from: prev,
            items: items.filter((item) => {
              if (item.category !== 'transport') return false;
              const key = parseSourceKey(item.sourceKey);
              if (key?.kind === 'leg') return key.from === prev.id && key.to === stop.id;
              if (item.routeStopRef) return item.routeStopRef === stop.id;
              return mentions(item, prev.name) && mentions(item, stop.name);
            }),
          }
        : null;
    return {
      stop,
      leg,
      items: items.filter((item) => {
        if (item.category === 'transport') return false;
        const key = parseSourceKey(item.sourceKey);
        if (key && key.kind !== 'leg') return key.stop === stop.id;
        if (item.routeStopRef) return item.routeStopRef === stop.id;
        return unlinked(item) && mentions(item, stop.name);
      }),
    };
  });
}

/** Partidas que no encajan en ningún destino o tramo (p. ej. Comida u Otros sin ciudad del viaje). */
export function ungroupedItems(
  groups: readonly DestinationGroup[],
  items: readonly BookingItem[],
): BookingItem[] {
  const grouped = new Set<BookingItemId>();
  for (const group of groups) {
    for (const item of group.items) grouped.add(item.id);
    if (group.leg) {
      for (const item of group.leg.items) grouped.add(item.id);
    }
  }
  return items.filter((item) => !grouped.has(item.id));
}
