import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, OriginId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import {
  TripOrigins,
  type OriginPlace,
  type OriginPreferencesView,
  type OriginView,
  type ResidentView,
  type TripOriginsSnapshot,
} from '../application/trip-origins';

const NO_PREFERENCES: OriginPreferencesView = {
  joinStopId: null,
  leaveStopId: null,
  arrivalMode: null,
  departureMode: null,
};

/** Doble de `TripOrigins` en memoria, con las reglas de RN-15 y RN-16 del dominio de trips. */
export class InMemoryTripOrigins extends TripOrigins {
  origins: OriginView[] = [];
  members: ResidentView[];
  failWith: DomainError | null = null;
  /** Viajes por los que se ha preguntado, para comprobarlo en los tests. */
  readonly trips = new Set<TripId>();
  private next = 1;

  constructor(members: readonly Pick<ResidentView, 'name'>[] = []) {
    super();
    this.members = members.map((m, i) => ({
      id: `00000000-0000-4000-8000-00000009${String(i).padStart(4, '0')}` as MemberId,
      name: m.name,
      color: '#22d3ee',
      livesIn: null,
    }));
  }

  private snap(): TripOriginsSnapshot {
    return { origins: [...this.origins], members: [...this.members] };
  }

  async snapshot(tripId: TripId): Promise<TripOriginsSnapshot | null> {
    this.trips.add(tripId);
    return this.snap();
  }

  async add(tripId: TripId, place: OriginPlace): Promise<Result<TripOriginsSnapshot, DomainError>> {
    this.trips.add(tripId);
    if (this.failWith) return err(this.failWith);
    const key = normalizeForComparison(place.name);
    if (this.origins.some((o) => normalizeForComparison(o.name) === key)) {
      return err(domainError('ORIGIN_DUPLICATED', `${place.name} ya es un origen`));
    }
    this.origins.push({
      id: `00000000-0000-4000-8000-00000008${String(this.next++).padStart(4, '0')}` as OriginId,
      ...place,
      preferences: NO_PREFERENCES,
    });
    return ok(this.snap());
  }

  async update(
    tripId: TripId,
    residence: OriginId | 'destination',
    preferences: OriginPreferencesView | null,
    residents: readonly MemberId[],
  ): Promise<Result<TripOriginsSnapshot, DomainError>> {
    this.trips.add(tripId);
    if (this.failWith) return err(this.failWith);
    if (preferences && residence !== 'destination') {
      this.origins = this.origins.map((o) => (o.id === residence ? { ...o, preferences } : o));
    }
    this.members = this.members.map((m) =>
      residents.includes(m.id)
        ? { ...m, livesIn: residence }
        : m.livesIn === residence
          ? { ...m, livesIn: null }
          : m,
    );
    return ok(this.snap());
  }

  async remove(
    tripId: TripId,
    originId: OriginId,
  ): Promise<Result<TripOriginsSnapshot, DomainError>> {
    this.trips.add(tripId);
    this.origins = this.origins.filter((o) => o.id !== originId);
    this.members = this.members.map((m) => (m.livesIn === originId ? { ...m, livesIn: null } : m));
    return ok(this.snap());
  }
}
