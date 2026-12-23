import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { addMember, createTrip, type Trip } from '../domain/trip';
import type { TripDefinitionInput } from '../domain/trip-definition';
import type { CurrentTravelerReader } from './current-traveler-reader';
import { writeError } from './save-guard';
import { TRIP_ERRORS } from './trip-errors';
import type { TripRepository } from './trip-repository';

/** Dónde se guarda un viaje nuevo. Lo elige la persona; sin cuenta, siempre en el dispositivo. */
export type TripPlace = 'device' | 'account';

/**
 * Comando CreateTrip (M02 «Define tu viaje», RN-01 a RN-06). Como el legacy
 * (`getViajeroAsTraveler`), el Viajero del dispositivo entra como primer integrante: organizador,
 * confirmado y enlazado a su perfil (D-24). El plan del viaje lo crea planning cuando haga falta.
 */
export class CreateTrip {
  constructor(
    private readonly trips: TripRepository,
    private readonly traveler: CurrentTravelerReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** `place` lo atiende la composición (`TRIPS_ACCOUNT`): aquí solo se guarda en el dispositivo. */
  async execute(
    definition: TripDefinitionInput,
    place: TripPlace = 'device',
  ): Promise<Result<Trip, DomainError>> {
    if (place !== 'device') return err(TRIP_ERRORS.noAccount());

    const created = createTrip({
      id: this.ids.next() as TripId,
      definition,
      meta: newMetadata(this.clock.now()),
    });
    if (!created.ok) return created;

    let trip = created.value;
    try {
      const me = await this.traveler.current();
      if (me) {
        const withMe = addMember(trip, {
          id: this.ids.next() as MemberId,
          name: me.name,
          role: 'organizer',
          status: 'confirmed',
          travelerProfileId: me.id,
        });
        if (withMe.ok) trip = withMe.value;
      }
    } catch (cause) {
      return err(TRIP_ERRORS.unavailable(cause));
    }

    try {
      await this.trips.save(trip);
    } catch (cause) {
      return err(writeError(cause));
    }
    return ok(trip);
  }
}
