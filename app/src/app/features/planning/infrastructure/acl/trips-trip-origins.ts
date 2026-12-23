import { Injectable, inject } from '@angular/core';
import {
  AddOrigin,
  GetTripQuery,
  LIVES_AT_DESTINATION,
  RemoveOrigin,
  SetResidents,
  UpdateOrigin,
  type Trip,
} from '@/features/trips/public-api';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { MemberId, OriginId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  TripOrigins,
  type OriginPlace,
  type OriginPreferencesView,
  type TripOriginsSnapshot,
} from '../../application/trip-origins';

/** Error del dominio de trips que deshace la transacción de la ventana M08. */
class OriginWriteError extends Error {
  constructor(readonly error: DomainError) {
    super(error.code);
  }
}

/** También la usan los viajes de la cuenta. */
export function toOriginsSnapshot(trip: Trip): TripOriginsSnapshot {
  return {
    origins: trip.origins.map((o) => ({
      id: o.id,
      name: o.name,
      countryName: o.countryName,
      point: o.point,
      preferences: o.preferences,
    })),
    members: trip.members
      .filter((m) => m.status !== 'inactive')
      .map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        livesIn: m.livesIn === LIVES_AT_DESTINATION ? 'destination' : m.livesIn,
        joinStopId: m.itinerary.joinStopId,
        leaveStopId: m.itinerary.leaveStopId,
        arrivalMode: m.itinerary.arrivalMode,
        departureMode: m.itinerary.departureMode,
        returnTo: m.itinerary.returnTo,
      })),
  };
}

const asSnapshot = <E>(result: Result<Trip, E>): Result<TripOriginsSnapshot, E> =>
  result.ok ? ok(toOriginsSnapshot(result.value)) : result;

/** Adaptador ACL de planning sobre la public-api de trips (DR-07): orígenes y residentes. */
@Injectable()
export class TripsTripOrigins extends TripOrigins {
  private readonly getTrip = inject(GetTripQuery);
  private readonly addOrigin = inject(AddOrigin);
  private readonly updateOrigin = inject(UpdateOrigin);
  private readonly removeOrigin = inject(RemoveOrigin);
  private readonly setResidents = inject(SetResidents);
  private readonly tx = inject(TransactionRunner);

  async snapshot(tripId: TripId): Promise<TripOriginsSnapshot | null> {
    const trip = await this.getTrip.execute(tripId);
    return trip ? toOriginsSnapshot(trip) : null;
  }

  async add(tripId: TripId, place: OriginPlace): Promise<Result<TripOriginsSnapshot, DomainError>> {
    const result = await this.addOrigin.execute({ tripId, ...place });
    return result.ok ? ok(toOriginsSnapshot(result.value.trip)) : result;
  }

  async update(
    tripId: TripId,
    residence: OriginId | 'destination',
    preferences: OriginPreferencesView | null,
    residents: readonly MemberId[],
  ): Promise<Result<TripOriginsSnapshot, DomainError>> {
    try {
      // Preferencias y residentes juntos: si falla uno, no queda nada a medias.
      const trip = await this.tx.run(async () => {
        if (residence !== 'destination' && preferences) {
          const updated = await this.updateOrigin.execute({
            tripId,
            originId: residence,
            preferences,
          });
          if (!updated.ok) throw new OriginWriteError(updated.error);
        }
        const saved = await this.setResidents.execute({
          tripId,
          residence: residence === 'destination' ? LIVES_AT_DESTINATION : residence,
          memberIds: residents,
        });
        if (!saved.ok) throw new OriginWriteError(saved.error);
        return saved.value;
      });
      return ok(toOriginsSnapshot(trip));
    } catch (cause) {
      if (cause instanceof OriginWriteError) return err(cause.error);
      throw cause;
    }
  }

  async remove(
    tripId: TripId,
    originId: OriginId,
  ): Promise<Result<TripOriginsSnapshot, DomainError>> {
    return asSnapshot(await this.removeOrigin.execute({ tripId, originId }));
  }
}
