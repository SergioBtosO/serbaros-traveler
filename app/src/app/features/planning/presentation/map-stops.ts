import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { Stop } from '../domain/stop';
import { CATEGORY_LABELS } from './country-categories';
import type { MapStop } from './map/map-view-model';

/**
 * Pines del mapa a partir de las paradas de la ruta (legacy l. 6427–6460): las paradas en el mismo
 * sitio (3 decimales) comparten pin, con el color de la visita más reciente y los números de todas.
 */
export function toMapStops(stops: readonly Stop[]): readonly MapStop[] {
  const groups = new Map<string, { stop: Stop; numbers: number[] }>();
  stops.forEach((stop, index) => {
    const id = `${stop.place.point.lat.toFixed(3)}_${stop.place.point.lon.toFixed(3)}`;
    const group = groups.get(id);
    if (group) {
      group.stop = stop;
      group.numbers.push(index + 1);
    } else groups.set(id, { stop, numbers: [index + 1] });
  });
  return [...groups.entries()].map(([id, { stop, numbers }]) => {
    const { place, paint } = stop;
    const repeated = numbers.length > 1;
    const visits = numbers.map((n) => `#${n}`).join(', ');
    return {
      id,
      lat: place.point.lat,
      lon: place.point.lon,
      color: paint.color,
      label: repeated ? `${place.name} (${numbers.join(',')})` : place.name,
      repeated,
      tooltip: {
        title: place.countryNameEs ? `${place.name} (${place.countryNameEs})` : place.name,
        detail: repeated
          ? `Visitada ${numbers.length} veces (Paradas ${visits})`
          : `Parada ${visits} • ${CATEGORY_LABELS[paint.category]}`,
        color: paint.color,
      },
    };
  });
}

/**
 * Veces que un lugar ya está en la ruta (RN-26, legacy l. 7433): mismo nombre normalizado y a menos de
 * 0,25° en latitud y longitud.
 */
export function timesInRoute(
  stops: readonly Stop[],
  place: { readonly name: string; readonly point: { readonly lat: number; readonly lon: number } },
): number {
  const name = normalizeForComparison(place.name);
  return stops.filter(
    (s) =>
      normalizeForComparison(s.place.name) === name &&
      Math.abs(s.place.point.lat - place.point.lat) < 0.25 &&
      Math.abs(s.place.point.lon - place.point.lon) < 0.25,
  ).length;
}
