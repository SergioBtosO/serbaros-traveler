/**
 * Contrato público de planning para otras features (DR-07). Solo se usa desde su infrastructure o
 * sus *.providers.ts (adaptadores ACL).
 * - trips: RemoveTripPlan y CopyTripPlan, en las cascadas de DeleteTrip y DuplicateTrip.
 * - reporting y notifications: GetPlanSummariesQuery (países, paradas, noches y km).
 * - trips: GetAgendaStopsQuery, paradas de la ruta de agenda para el recorrido de los integrantes.
 * - data-portability: GetTripPlanQuery (export) e ImportTripPlan, dentro de la transacción del importador.
 */
export type { TripPlan } from './domain/trip-plan';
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
