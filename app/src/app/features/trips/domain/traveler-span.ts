import type { StopId } from '@/shared/kernel/domain/ids';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { Member } from './member';
import type { Origin } from './origin';

/** Parada de la ruta de agenda, en orden (C2). Las aporta Planning por `RouteStopsReader`. */
export interface RouteStopRef {
  readonly id: StopId;
  readonly name: string;
}

/** Tramo de la ruta que hace una persona (legacy `getTravelerSpan`, l. 13741). */
export interface TravelerSpan {
  /** Índices de la primera y la última parada en las que está; con ruta vacía, `-1`. */
  readonly start: number;
  readonly end: number;
  /** Hace la ruta entera, del destino al final. */
  readonly full: boolean;
  /** Avisos si la parada elegida ya no está en la ruta (RN-18). */
  readonly warnings: readonly string[];
  /** Medios propios, o los de su origen (legacy: el integrante hereda del origen). */
  readonly arrivalMode: TransportMode | null;
  readonly departureMode: TransportMode | null;
}

/**
 * Qué parte de la ruta de agenda hace una persona (RN-18, legacy `getTravelerSpan`): se une en la
 * parada de su recorrido o, si no la indica, en la de su origen; si no, en el destino. Deja la ruta en
 * la parada indicada siempre que esté a partir de donde se unió; si no, al final. Las paradas van por
 * id (C11), así que una parada borrada de la ruta da un aviso y se asume el destino o el final.
 */
export function travelerSpan(
  member: Pick<Member, 'livesIn' | 'itinerary'>,
  origins: readonly Origin[],
  stops: readonly RouteStopRef[],
): TravelerSpan {
  const origin = origins.find((o) => o.id === member.livesIn);
  const joinId = member.itinerary.joinStopId ?? origin?.preferences.joinStopId ?? null;
  const leaveId = member.itinerary.leaveStopId ?? origin?.preferences.leaveStopId ?? null;
  const arrivalMode = member.itinerary.arrivalMode ?? origin?.preferences.arrivalMode ?? null;
  const departureMode = member.itinerary.departureMode ?? origin?.preferences.departureMode ?? null;
  if (!stops.length) {
    return { start: -1, end: -1, full: true, warnings: [], arrivalMode, departureMode };
  }

  const warnings: string[] = [];
  let start = 0;
  if (joinId) {
    const i = stops.findIndex((s) => s.id === joinId);
    if (i >= 0) start = i;
    else warnings.push('La parada donde se une ya no está en la ruta: se une en el destino');
  }
  let end = stops.length - 1;
  if (leaveId) {
    const j = stops.findIndex((s, index) => index >= start && s.id === leaveId);
    if (j >= 0) end = j;
    else
      warnings.push(
        `La parada donde deja la ruta no está después de ${stops[start].name}: se asume el final`,
      );
  }
  return {
    start,
    end,
    full: start === 0 && end === stops.length - 1,
    warnings,
    arrivalMode,
    departureMode,
  };
}

/**
 * Resumen del tramo (legacy `describeTravelerRouteHtml`, l. 13820): «Madrid → 2 paradas → Roma» y la
 * etiqueta «Ruta completa» o «3 de 5 paradas». Vacío si la ruta no tiene paradas.
 */
export function describeSpan(
  span: TravelerSpan,
  stops: readonly RouteStopRef[],
): { readonly route: string; readonly tag: string } {
  if (span.start < 0) return { route: '', tag: '' };
  const count = span.end - span.start + 1;
  const middle = count - 2;
  const route =
    count === 1
      ? stops[span.start].name
      : `${stops[span.start].name} → ${
          middle > 0 ? `${middle} ${middle === 1 ? 'parada' : 'paradas'} → ` : ''
        }${stops[span.end].name}`;
  return { route, tag: span.full ? 'Ruta completa' : `${count} de ${stops.length} paradas` };
}

/**
 * Quién está en cada parada de la ruta de agenda (legacy `getRoutePresence`, l. 13761): por cada
 * parada, los integrantes activos cuyo tramo la incluye. Lo usarán Reservas y Presupuesto (S05).
 */
export function routePresence(
  members: readonly Member[],
  origins: readonly Origin[],
  stops: readonly RouteStopRef[],
): ReadonlyMap<StopId, readonly Member['id'][]> {
  const active = members.filter((m) => m.status !== 'inactive');
  const spans = new Map(active.map((m) => [m.id, travelerSpan(m, origins, stops)]));
  return new Map(
    stops.map((stop, index) => [
      stop.id,
      active
        .filter((m) => {
          const span = spans.get(m.id)!;
          return index >= span.start && index <= span.end;
        })
        .map((m) => m.id),
    ]),
  );
}
