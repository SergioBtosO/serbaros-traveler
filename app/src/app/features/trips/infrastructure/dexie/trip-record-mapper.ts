import type { TripRecord } from '@/shared/infrastructure/db/trips-tables';
import type { LegacyId, TripId } from '@/shared/kernel/domain/ids';
import { parseInstant } from '@/shared/kernel/domain/time';
import { validateTrip, type Trip } from '../../domain/trip';

/** Versión del formato de `TripRecord.data`. Subirla exige un `upgrade` en TravelerDb y su test. */
export const TRIP_RECORD_SCHEMA = 1;

/** Contenido del agregado en el registro (todo menos identidad y metadatos, que van arriba). */
type TripData = Pick<Trip, 'definition' | 'members' | 'origins' | 'groups' | 'fieldsConfig'>;

export function toTripRecord(trip: Trip): TripRecord {
  const data: TripData = {
    definition: trip.definition,
    members: trip.members,
    origins: trip.origins,
    groups: trip.groups,
    fieldsConfig: trip.fieldsConfig,
  };
  return {
    id: trip.id,
    ...(trip.legacyId ? { legacyId: trip.legacyId } : {}),
    schemaVersion: TRIP_RECORD_SCHEMA,
    version: trip.meta.version,
    createdAt: trip.meta.createdAt,
    updatedAt: trip.meta.updatedAt,
    // Copia estructurada: el registro no comparte referencias con el agregado en memoria.
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

/**
 * Rehidrata y valida con el dominio (`validateTrip`). Un registro corrupto, de un formato que no
 * se conoce o que no cumple las invariantes se trata como ilegible (`null`): nunca se reescribe.
 */
export function toTrip(record: TripRecord): Trip | null {
  if (record.schemaVersion !== TRIP_RECORD_SCHEMA) return null;
  const createdAt = parseInstant(String(record.createdAt ?? ''));
  const updatedAt = parseInstant(String(record.updatedAt ?? ''));
  if (!createdAt || !updatedAt) return null;
  const data = record.data as unknown as TripData | undefined;
  if (!data || typeof data !== 'object') return null;
  const trip: Trip = {
    id: record.id as TripId,
    ...(record.legacyId ? { legacyId: record.legacyId as LegacyId } : {}),
    definition: data.definition,
    members: data.members,
    origins: data.origins,
    groups: data.groups,
    fieldsConfig: data.fieldsConfig,
    meta: { createdAt, updatedAt, version: record.version },
  };
  try {
    const valid = validateTrip(trip);
    return valid.ok ? valid.value : null;
  } catch {
    return null; // forma inesperada (p. ej. un array ausente): ilegible
  }
}
