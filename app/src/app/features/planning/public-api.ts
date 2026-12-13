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
 * - reporting (S06, TV1-037): GetReportPlanQuery, la ruta de agenda con su estimación, los países
 *   pintados y el color de la ruta, para el informe y el PNG del mapa (D-49). Se compone en
 *   `reporting.providers.ts` con GetTripPlanQuery y GetAgendaRoutePlanQuery.
 */
export type { TripPlan } from './domain/trip-plan';
export { AGENDA_ROUTE_CHANGED, type AgendaRouteChanged } from './domain/trip-plan';
export {
  GetAgendaRoutePlanQuery,
  type AgendaRoutePlan,
  type AgendaRoutePlanStop,
} from './application/agenda-route-plan.query';
export {
  GetReportPlanQuery,
  type ReportPlan,
  type ReportPlanCountry,
  type ReportPlanStop,
} from './application/report-plan.query';
export { SearchPlacesQuery } from './application/search-places.query';
export type { GeocoderScope, PlaceCandidate } from './application/geocoder';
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
export { countryKeyFromAtlasName } from './domain/atlas-country-keys';
