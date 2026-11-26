import type { TripPlanRecord } from '@/shared/infrastructure/db/planning-tables';
import type { TripId } from '@/shared/kernel/domain/ids';
import { parseInstant } from '@/shared/kernel/domain/time';
import { validateTripPlan, type TripPlan } from '../../domain/trip-plan';

/** Versión del formato de `TripPlanRecord.data`. Subirla exige un `upgrade` en TravelerDb y su test. */
export const TRIP_PLAN_RECORD_SCHEMA = 1;

type TripPlanData = Omit<TripPlan, 'tripId' | 'meta'>;

export function toTripPlanRecord(plan: TripPlan): TripPlanRecord {
  const { tripId, meta, ...data } = plan;
  return {
    tripId,
    schemaVersion: TRIP_PLAN_RECORD_SCHEMA,
    version: meta.version,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

/** Rehidrata y valida con `validateTripPlan`. Ilegible → `null`, sin reescribirlo. */
export function toTripPlan(record: TripPlanRecord): TripPlan | null {
  if (record.schemaVersion !== TRIP_PLAN_RECORD_SCHEMA) return null;
  const createdAt = parseInstant(String(record.createdAt ?? ''));
  const updatedAt = parseInstant(String(record.updatedAt ?? ''));
  const data = record.data as unknown as TripPlanData | undefined;
  if (!createdAt || !updatedAt || !data || typeof data !== 'object') return null;
  const plan: TripPlan = {
    ...data,
    tripId: record.tripId as TripId,
    meta: { createdAt, updatedAt, version: record.version },
  };
  try {
    const valid = validateTripPlan(plan);
    return valid.ok ? valid.value : null;
  } catch {
    return null; // forma inesperada: ilegible
  }
}
