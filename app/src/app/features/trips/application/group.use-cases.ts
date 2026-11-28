import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { GroupType } from '../domain/group';
import { removeGroup, saveGroup, type Trip } from '../domain/trip';
import { TRIP_ACTIVITY } from './activity-notes';
import type { TripEditor } from './trip-editor';

/**
 * Comando SaveGroup (TV1-029, P12, RN-19): crea o edita un grupo personalizado. Si otro grupo tiene
 * exactamente las mismas personas, se le suman los tipos en lugar de duplicarlo (`merged`).
 */
export class SaveGroup {
  constructor(
    private readonly editor: TripEditor,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: {
    readonly tripId: TripId;
    /** `null` para un grupo nuevo. */
    readonly groupId: GroupId | null;
    readonly name: string;
    readonly types: readonly GroupType[];
    readonly memberIds: readonly MemberId[];
  }): Promise<Result<{ trip: Trip; merged: boolean }, DomainError>> {
    const id = input.groupId ?? (this.ids.next() as GroupId);
    let merged = false;
    // Al fusionar con un grupo gemelo, el grupo resultante es el gemelo (m1).
    let savedId = id;
    const result = await this.editor.edit(
      input.tripId,
      (trip) => {
        const saved = saveGroup(trip, {
          id,
          name: input.name,
          types: input.types,
          memberIds: input.memberIds,
        });
        if (!saved.ok) return saved;
        merged = saved.value.merged;
        savedId = saved.value.groupId;
        return ok(saved.value.trip);
      },
      (_, after) => TRIP_ACTIVITY.groupSaved(after, savedId, input.groupId === null && !merged),
    );
    return result.ok ? ok({ trip: result.value, merged }) : result;
  }
}

/** Comando RemoveGroup (P12): las personas siguen en el viaje. La confirmación es de la UI. */
export class RemoveGroup {
  constructor(private readonly editor: TripEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly groupId: GroupId;
  }): Promise<Result<Trip, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (trip) => removeGroup(trip, input.groupId),
      () => TRIP_ACTIVITY.groupRemoved(),
    );
  }
}
