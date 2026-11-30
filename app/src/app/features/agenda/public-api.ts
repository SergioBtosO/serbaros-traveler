/**
 * Contrato público de agenda para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - trips: CopyTripAgenda y RemoveTripAgenda (TripDependents, cascadas de DuplicateTrip y DeleteTrip).
 * - data-portability: ExportTripAgenda y RestoreTripAgenda (respaldo nativo v6, adenda S05 de ADR-005).
 * - planning: GetAgendaSummariesQuery (¿hay trabajo al cambiar la ruta de agenda?, D-43).
 */
export { GetAgendaSummariesQuery, type AgendaSummary } from './application/agenda-summaries.query';
export {
  CopyTripAgenda,
  RemoveTripAgenda,
  type TripCopyMaps,
} from './application/trip-agenda.use-cases';
export {
  ExportTripAgenda,
  InvalidPortableAgendaError,
  PORTABLE_AGENDA_SCHEMA,
  RestoreTripAgenda,
  type PortableAgendaEntryRecord,
  type PortableAgendaMigration,
  type PortableExperienceRecord,
  type PortableFileRef,
  type PortableTripAgenda,
} from './application/trip-agenda-portability';
