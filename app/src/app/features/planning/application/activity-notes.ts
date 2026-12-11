import type { ActivityNote } from '@/shared/kernel/domain/activity';
import type { RouteId, StopId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { CustomRates } from '../domain/stop';
import { TRANSPORT_LABELS } from '../domain/transport-labels';
import { editingRoute, type TripPlan } from '../domain/trip-plan';

/**
 * Textos de la bitácora del Planificador (RN-10), los de `logTripChange` del legacy. Solo llevan
 * nombres de lugares y rutas, que no son datos personales (ADR-007).
 */

const stopName = (plan: TripPlan, stopId: StopId) =>
  plan.routes.flatMap((r) => r.stops).find((s) => s.id === stopId)?.place.name ?? 'una parada';

const routeName = (plan: TripPlan, routeId: RouteId) =>
  plan.routes.find((r) => r.id === routeId)?.name ?? 'una ruta';

const route = (text: string): ActivityNote => ({ category: 'route', text });
const budget = (text: string): ActivityNote => ({ category: 'budget', text });

export const ACTIVITY = {
  stopAdded(plan: TripPlan, stopId: StopId): ActivityNote {
    const stops = editingRoute(plan).stops;
    const stop = stops.find((s) => s.id === stopId);
    return route(
      `Se añadió parada #${stops.length}: ${stop?.place.name ?? 'una parada'} ` +
        `(${stop?.nights ?? 0} noches)`,
    );
  },
  stopRemoved: (before: TripPlan, stopId: StopId) =>
    route(`Se eliminó la parada: ${stopName(before, stopId)}`),
  transportChanged: (plan: TripPlan, stopId: StopId, mode: TransportMode) =>
    route(`Transporte hacia ${stopName(plan, stopId)} cambiado a ${TRANSPORT_LABELS[mode]}`),
  nightsChanged: (plan: TripPlan, stopId: StopId, nights: number) =>
    budget(`Noches en ${stopName(plan, stopId)} ajustadas a ${nights}`),
  customRate(plan: TripPlan, stopId: StopId, kind: keyof CustomRates, rate: Money | null) {
    const name = stopName(plan, stopId);
    if (!rate) return budget(`Tarifa orientativa de nuevo en ${name}`);
    const amount = formatAmount(rate);
    return budget(
      kind === 'lodging'
        ? `Hospedaje en ${name} ajustado a ${amount}/noche`
        : kind === 'food'
          ? `Comida en ${name} ajustada a ${amount}/día`
          : `Costo de transporte hacia ${name} ajustado a ${amount}`,
    );
  },
  freeStays: (plan: TripPlan, stopIds: readonly StopId[], free: boolean) => {
    const names = stopIds.map((id) => stopName(plan, id)).join(', ');
    return budget(
      free
        ? `Hospedaje gratuito en ${names}`
        : `Tarifa orientativa de hospedaje de nuevo en ${names}`,
    );
  },
  ratesReset: () => budget('Tarifas automáticas del presupuesto restablecidas'),
  routeCreated: (plan: TripPlan, mode: 'empty' | 'copy') =>
    route(
      mode === 'copy'
        ? `Ruta duplicada: ${editingRoute(plan).name}`
        : `Nueva ruta vacía: ${editingRoute(plan).name}`,
    ),
  routeRenamed: (before: TripPlan, after: TripPlan, routeId: RouteId) =>
    route(`Ruta renombrada: ${routeName(before, routeId)} → ${routeName(after, routeId)}`),
  routeDeleted: (before: TripPlan, routeId: RouteId) =>
    route(`Ruta eliminada: ${routeName(before, routeId)}`),
  agendaRouteChosen: (plan: TripPlan, routeId: RouteId) =>
    route(`Ruta elegida para la agenda: ${routeName(plan, routeId)}`),
  mapCleared: () => route('Mapa y paradas de la ruta en edición restablecidos'),
  stopConverted: (before: TripPlan, stopId: StopId) =>
    route(`${stopName(before, stopId)} pasa de parada a origen`),
};
