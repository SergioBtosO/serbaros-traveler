import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import { GetTripQuery } from '../../application/get-trip.query';
import { RemoveGroup, SaveGroup } from '../../application/group.use-cases';
import { RouteStopsReader, type RouteStopOption } from '../../application/route-stops-reader';
import { autoOriginGroups } from '../../domain/auto-origin-groups';
import type { Group, GroupType } from '../../domain/group';
import { LIVES_AT_DESTINATION } from '../../domain/member';
import type { Trip } from '../../domain/trip';
import { tripErrorMessage } from '../trip-messages';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado de la pantalla de Grupos (TV1-029, P12): los grupos por origen se derivan de dónde vive cada
 * persona (`autoOriginGroups`) y los personalizados se guardan en el viaje (RN-19).
 */
@Injectable()
export class GroupsStore {
  private readonly getTrip = inject(GetTripQuery);
  private readonly routeStops = inject(RouteStopsReader);
  private readonly saveGroup = inject(SaveGroup);
  private readonly removeGroup = inject(RemoveGroup);

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  readonly trip = signal<Trip | null>(null);
  readonly stops = signal<readonly RouteStopOption[]>([]);
  readonly state = signal<LoadState>('loading');
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

  readonly members = computed(() =>
    (this.trip()?.members ?? []).filter((m) => m.status !== 'inactive'),
  );
  readonly origins = computed(() => {
    const trip = this.trip();
    if (!trip) return [];
    const activeOriginIds = new Set(
      trip.members
        .filter((m) => m.status !== 'inactive' && m.livesIn && m.livesIn !== LIVES_AT_DESTINATION)
        .map((m) => m.livesIn),
    );
    return trip.origins.filter((o) => activeOriginIds.has(o.id));
  });
  readonly custom = computed(() => this.trip()?.groups ?? []);
  readonly auto = computed(() => {
    const trip = this.trip();
    return trip ? autoOriginGroups(trip, this.stops()[0]?.name ?? null) : [];
  });

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    void this.routeStops.agendaStops(tripId).then(
      (stops) => this.tripId === tripId && this.stops.set(stops),
      () => undefined,
    );
    try {
      const trip = await this.getTrip.execute(tripId);
      if (this.tripId !== tripId) return;
      this.trip.set(trip);
      this.state.set(trip ? 'ready' : 'missing');
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  save(
    groupId: GroupId | null,
    name: string,
    types: readonly GroupType[],
    memberIds: readonly MemberId[],
  ): Promise<string | null> {
    return this.run(async (tripId) => {
      const result = await this.saveGroup.execute({ tripId, groupId, name, types, memberIds });
      return result.ok
        ? {
            ok: true as const,
            value: {
              trip: result.value.trip,
              message: result.value.merged
                ? 'Ya había un grupo con las mismas personas: se le han sumado los tipos'
                : `Grupo ${name.trim()} guardado`,
            },
          }
        : result;
    });
  }

  remove(group: Group): Promise<string | null> {
    return this.run(async (tripId) => {
      const result = await this.removeGroup.execute({ tripId, groupId: group.id });
      return result.ok
        ? {
            ok: true as const,
            value: { trip: result.value, message: `Grupo ${group.name} eliminado` },
          }
        : result;
    });
  }

  private run(
    command: (tripId: TripId) => Promise<Result<{ trip: Trip; message: string }, DomainError>>,
  ): Promise<string | null> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return null;
      const result = await command(tripId);
      if (this.tripId !== tripId) return null;
      if (!result.ok) {
        const message = tripErrorMessage(result.error);
        this.error.set(message);
        return message;
      }
      this.error.set(null);
      this.trip.set(result.value.trip);
      this.announcement.set(result.value.message);
      return null;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}
