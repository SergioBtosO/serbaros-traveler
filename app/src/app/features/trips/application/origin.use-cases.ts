import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { GeoPoint } from '@/shared/kernel/domain/geo-point';
import type { MemberId, OriginId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { LIVES_AT_DESTINATION } from '../domain/member';
import type { OriginPreferences } from '../domain/origin';
import { addOrigin, removeOrigin, setResidents, updateOrigin, type Trip } from '../domain/trip';
import { TRIP_ACTIVITY } from './activity-notes';
import type { TripEditor } from './trip-editor';

/**
 * Comandos de orígenes (TV1-029, legacy `addTripOrigin`, `removeTripOrigin` y M08): ciudades donde
 * viven integrantes, fuera de la ruta (RN-15, RN-16). Los usa el Planificador por su ACL.
 */

/** Comando AddOrigin (RN-15): nombre único sin tildes ni mayúsculas. */
export class AddOrigin {
  constructor(
    private readonly editor: TripEditor,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: {
    readonly tripId: TripId;
    readonly name: string;
    readonly countryName: string;
    readonly point: GeoPoint | null;
  }): Promise<Result<{ trip: Trip; originId: OriginId }, DomainError>> {
    const originId = this.ids.next() as OriginId;
    const result = await this.editor.edit(
      input.tripId,
      (trip) =>
        addOrigin(trip, {
          id: originId,
          name: input.name,
          countryName: input.countryName,
          point: input.point,
        }),
      (_, after) => TRIP_ACTIVITY.originAdded(after, originId),
    );
    return result.ok ? ok({ trip: result.value, originId }) : result;
  }
}

/** Comando UpdateOrigin (M08): dónde se unen y dejan la ruta sus integrantes y en qué viajan. */
export class UpdateOrigin {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly originId: OriginId;
    readonly preferences: OriginPreferences;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => {
        const origin = trip.origins.find((o) => o.id === input.originId);
        return updateOrigin(trip, input.originId, {
          name: origin?.name ?? '',
          preferences: input.preferences,
        });
      },
      (_, after) => TRIP_ACTIVITY.originUpdated(after, input.originId),
    );
  }
}

/** Comando RemoveOrigin (RN-16): sus integrantes quedan sin origen. La confirmación es de la UI. */
export class RemoveOrigin {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly originId: OriginId;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => removeOrigin(trip, input.originId),
      (before) => TRIP_ACTIVITY.originRemoved(before, input.originId),
    );
  }
}

/** Comando SetResidents (M08): quién vive en un origen o en el destino. */
export class SetResidents {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly residence: OriginId | typeof LIVES_AT_DESTINATION;
    readonly memberIds: readonly MemberId[];
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => setResidents(trip, input.residence, input.memberIds),
      () => TRIP_ACTIVITY.residentsSet(input.memberIds.length),
    );
  }
}
