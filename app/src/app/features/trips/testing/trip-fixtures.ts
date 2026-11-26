import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { addMember, createTrip, type Trip } from '../domain/trip';
import type { TripDefinitionInput } from '../domain/trip-definition';

/** Fixtures sintéticos de viajes (sin PII real). */
const uuid = (block: string, n: number) =>
  `00000000-0000-4000-8000-${block}${String(n).padStart(4, '0')}`;
export const tripId = (n: number) => uuid('00000001', n) as TripId;
export const memberId = (n: number) => uuid('00000002', n) as MemberId;

export const DEFINITION: TripDefinitionInput = {
  title: 'Japón',
  startDate: '2026-12-09' as LocalDate,
  endDate: '2026-12-16' as LocalDate,
  membersMin: 2,
  membersMax: 8,
  baseCurrency: 'EUR',
};

/** Viaje válido con un integrante, creado en `at`. */
export function sampleTrip(
  n = 1,
  at = '2026-11-25T10:00:00.000Z',
  definition: Partial<TripDefinitionInput> = {},
): Trip {
  const created = createTrip({
    id: tripId(n),
    definition: { ...DEFINITION, ...definition },
    meta: newMetadata(at as Instant),
  });
  if (!created.ok) throw new Error(created.error.code);
  const withMember = addMember(created.value, {
    id: memberId(n),
    name: 'Integrante de prueba',
    role: 'organizer',
  });
  if (!withMember.ok) throw new Error(withMember.error.code);
  return withMember.value;
}

/** La siguiente versión de un viaje, como la deja un caso de uso antes de guardar. */
export const nextVersion = (trip: Trip, at: string, title = trip.definition.title): Trip => ({
  ...trip,
  definition: { ...trip.definition, title },
  meta: touch(trip.meta, at as Instant),
});
