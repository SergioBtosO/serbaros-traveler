/**
 * Contrato público de agenda para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - trips: CopyTripAgenda y RemoveTripAgenda (TripDependents, cascadas de DuplicateTrip y DeleteTrip).
 * - planning: GetAgendaSummariesQuery (¿hay trabajo al cambiar la ruta de agenda?, D-43).
 */
export { GetAgendaSummariesQuery, type AgendaSummary } from './application/agenda-summaries.query';
export {
  CopyTripAgenda,
  RemoveTripAgenda,
  type TripCopyMaps,
} from './application/trip-agenda.use-cases';
