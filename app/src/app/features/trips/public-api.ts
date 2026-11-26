/**
 * Contrato público de trips para otras features (DR-07). Solo se usa desde su infrastructure o sus
 * *.providers.ts (adaptadores ACL).
 * - reporting y notifications: ListTripsQuery y GetTripQuery (lectura).
 * - reporting: DuplicateTrip y DeleteTrip, acciones de la tarjeta de Mis viajes (borrar con D-21).
 * - data-portability: ImportTrip y DeleteTrip, dentro de la transacción del importador.
 * - el shell (DR-15): GetTripQuery para el espacio del viaje.
 */
export type { Trip } from './domain/trip';
export type { Member } from './domain/member';
export { effectiveHeadcount } from './domain/headcount-policy';
export { DeleteTrip } from './application/delete-trip.use-case';
export { COPY_SUFFIX, DuplicateTrip } from './application/duplicate-trip.use-case';
export { GetTripQuery } from './application/get-trip.query';
export { ImportTrip, InvalidTripError } from './application/import-trip.use-case';
export { ListTripsQuery } from './application/list-trips.query';
export { RenameLinkedMembers } from './application/rename-linked-members.use-case';
