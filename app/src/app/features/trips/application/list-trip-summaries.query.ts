import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { effectiveHeadcount, registeredMembers } from '../domain/headcount-policy';
import type { Trip } from '../domain/trip';
import type { TripRepository } from './trip-repository';

/** Modelo de lectura ligero de `Trip` para reporting y notifications (m10): sin PII ni detalles. */
export interface TripSummary {
  readonly id: TripId;
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly updatedAt: Instant;
  readonly baseCurrency: Currency;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly activeMembers: number;
  readonly effectivePeople: number;
  readonly hasOrigins: boolean;
  readonly membersWithoutOrigin: number;
  readonly unconfirmedMembers: number;
}

export function toTripSummary(trip: Trip): TripSummary {
  const active = registeredMembers(trip.members);
  return {
    id: trip.id,
    title: trip.definition.title,
    startDate: trip.definition.dates.start,
    endDate: trip.definition.dates.end,
    updatedAt: trip.meta.updatedAt,
    baseCurrency: trip.definition.baseCurrency,
    membersMin: trip.definition.membersMin,
    membersMax: trip.definition.membersMax,
    activeMembers: active.length,
    effectivePeople: effectiveHeadcount(trip.members, trip.definition.membersMin),
    hasOrigins: trip.origins.length > 0,
    membersWithoutOrigin: active.filter((m) => m.livesIn === null).length,
    unconfirmedMembers: active.filter((m) => m.status === 'pending').length,
  };
}

/** Consulta ListTripSummariesQuery (m10): proyección de solo lectura, del más reciente al más antiguo. */
export class ListTripSummariesQuery {
  constructor(private readonly trips: TripRepository) {}

  async execute(): Promise<readonly TripSummary[]> {
    return (await this.trips.list()).map(toTripSummary);
  }
}
