/**
 * Contrato público de trips para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - reporting y notifications: ListTripSummariesQuery y TripSummary (proyección sin PII, m10).
 * - reporting: DuplicateTrip y DeleteTrip, acciones de la tarjeta de Mis viajes (borrar con D-21).
 * - data-portability: ListTripsQuery, ImportTrip y DeleteTrip, dentro de la transacción del importador.
 * - profile: RenameLinkedMembers (RN-65).
 * - el shell (DR-15): GetTripQuery y GetTripCoverQuery para el espacio del viaje.
 * - reporting: GetTripCoverQuery, la portada de las tarjetas de Mis viajes (RN-07).
 * - planning: GetTripQuery, headcountOf (meta y total del grupo, TV1-030), confirmedMembers y
 *   registeredMembers (Resumen, P08), UpdateTripDefinition y toDefinitionInput («Editar meta» del
 *   Presupuesto, RN-06), GetTripActivityQuery y ClearTripActivity (bitácora, RN-10), AddOrigin, UpdateOrigin, RemoveOrigin y SetResidents (orígenes del
 *   Planificador, TV1-029).
 * - bookings (S05): GetTripPresenceQuery, integrantes sin PII y presencia por parada de la ruta de
 *   agenda (generar partidas y repartir, RN-42, D-18). bookings la compone con GetTripQuery.
 */
export type { Trip } from './domain/trip';
export type { Member } from './domain/member';
export { LIVES_AT_DESTINATION } from './domain/member';
export type { Origin, OriginPreferences } from './domain/origin';
export {
  AddOrigin,
  RemoveOrigin,
  SetResidents,
  UpdateOrigin,
} from './application/origin.use-cases';
export type { TripSummary } from './application/list-trip-summaries.query';
export {
  confirmedMembers,
  effectiveHeadcount,
  headcountOf,
  registeredMembers,
  type Headcount,
} from './domain/headcount-policy';
export { DeleteTrip } from './application/delete-trip.use-case';
export { COPY_SUFFIX, DuplicateTrip } from './application/duplicate-trip.use-case';
export { GetTripQuery } from './application/get-trip.query';
export { UpdateTripDefinition } from './application/update-trip-definition.use-case';
export { toDefinitionInput } from './domain/trip-definition';
export { GetTripCoverQuery } from './application/set-trip-cover.use-case';
export {
  GetTripPresenceQuery,
  type PresenceMember,
  type TripPresence,
  type TripSource,
} from './application/trip-presence.query';
export {
  ClearTripActivity,
  GetTripActivityQuery,
  type TripActivityItem,
} from './application/trip-activity.use-cases';
export { ImportTrip, InvalidTripError } from './application/import-trip.use-case';
export { ListTripSummariesQuery } from './application/list-trip-summaries.query';
export { ListTripsQuery } from './application/list-trips.query';
export { RenameLinkedMembers } from './application/rename-linked-members.use-case';
