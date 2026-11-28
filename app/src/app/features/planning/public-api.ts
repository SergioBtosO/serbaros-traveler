/**
 * Contrato público de planning para otras features (DR-07). Solo se usa desde su infrastructure o
 * sus *.providers.ts (adaptadores ACL).
 * - trips: RemoveTripPlan y CopyTripPlan, en las cascadas de DeleteTrip y DuplicateTrip.
 * - reporting y notifications: GetPlanSummariesQuery (países, paradas, noches y km).
 * - trips: GetAgendaStopsQuery, paradas de la ruta de agenda para el recorrido de los integrantes.
 * - data-portability: GetTripPlanQuery (export) e ImportTripPlan, dentro de la transacción del importador.
 * - bookings y agenda (S05): el evento AgendaRouteChanged (ADR-020), al que se suscriben en su
 *   composición, y GetAgendaRoutePlanQuery: la ruta de agenda con noches, tramos y estimación por
 *   persona de cada parada (generar partidas y montar el calendario).
 */
export type { TripPlan } from './domain/trip-plan';
export { AGENDA_ROUTE_CHANGED, type AgendaRouteChanged } from './domain/trip-plan';
export {
  GetAgendaRoutePlanQuery,
  type AgendaRoutePlan,
  type AgendaRoutePlanStop,
} from './application/agenda-route-plan.query';
export {
  CopyTripPlan,
  GetAgendaStopsQuery,
  type AgendaStop,
  GetPlanSummariesQuery,
  GetTripPlanQuery,
  ImportTripPlan,
  InvalidTripPlanError,
  RemoveTripPlan,
  type TripPlanSummary,
} from './application/trip-plan.use-cases';
