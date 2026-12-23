import type { ProviderToken } from '@angular/core';
import { LIVES_AT_DESTINATION, SetResidents, UpdateOrigin } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { err, ok } from '@/shared/kernel/domain/result';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { ConvertStopToOrigin } from '../../application/convert-stop-to-origin.use-case';
import { PLAN_ERRORS } from '../../application/plan-errors';
import type { RemoveRouteStop } from '../../application/route-stop.use-cases';
import type { TripOrigins, TripOriginsSnapshot } from '../../application/trip-origins';
import type { TripPlanRepository } from '../../application/trip-plan-repository';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { editingRoute } from '../../domain/trip-plan';
import { toOriginsSnapshot } from '../acl/trips-trip-origins';

type Get = <T>(token: ProviderToken<T>) => T;

/** Preferencias y residentes en dos peticiones. Si falla la segunda, repetir la acción lo completa. */
export const updateOriginAndResidents =
  (get: Get): TripOrigins['update'] =>
  async (tripId, residence, preferences, residents) => {
    if (residence !== 'destination' && preferences) {
      const updated = await get(UpdateOrigin).execute({ tripId, originId: residence, preferences });
      if (!updated.ok) return updated;
    }
    const saved = await get(SetResidents).execute({
      tripId,
      residence: residence === 'destination' ? LIVES_AT_DESTINATION : residence,
      memberIds: residents,
    });
    return saved.ok ? ok(toOriginsSnapshot(saved.value)) : saved;
  };

/**
 * Pasa una parada a origen sin transacción: añade el origen, mueve a quien vivía en el destino y, **al
 * final**, quita la parada. Si algo falla antes, la parada sigue ahí y repetir la acción lo termina.
 */
export const convertStopToOrigin =
  (
    plans: TripPlanRepository,
    origins: TripOrigins,
    removeStop: RemoveRouteStop['execute'],
  ): ConvertStopToOrigin['execute'] =>
  async ({ tripId, stopId }) => {
    const plan = await plans.get(tripId);
    if (!plan) return err(PLAN_ERRORS.tripNotFound());
    const route = editingRoute(plan);
    const stop = route.stops.find((s) => s.id === stopId);
    if (!stop) return err(domainError('STOP_NOT_FOUND', 'La parada no existe en la ruta'));

    const added = await origins.add(tripId, {
      name: stop.place.name,
      countryName: stop.place.countryNameEs,
      point: stop.place.point,
    });
    if (!added.ok && added.error.code !== 'ORIGIN_DUPLICATED') return added;
    let snapshot = added.ok ? added.value : await origins.snapshot(tripId);
    if (!snapshot) return err(PLAN_ERRORS.tripNotFound());

    if (route.id === plan.agendaRouteId && route.stops[0].id === stopId) {
      const moved = await moveDestinationResidents(origins, tripId, stop.place.name, snapshot);
      if (!moved.ok) return moved;
      snapshot = moved.value;
    }
    const removed = await removeStop({ tripId, stopId });
    return removed.ok ? ok({ plan: removed.value.plan, origins: snapshot }) : removed;
  };

async function moveDestinationResidents(
  origins: TripOrigins,
  tripId: TripId,
  city: string,
  snapshot: TripOriginsSnapshot,
) {
  const key = normalizeForComparison(city);
  const target = snapshot.origins.find((o) => normalizeForComparison(o.name) === key);
  const living = (where: string) =>
    snapshot.members.filter((m) => m.livesIn === where).map((m) => m.id);
  const fromDestination = living('destination');
  if (!target || fromDestination.length === 0) return ok(snapshot);
  return origins.update(tripId, target.id, null, [...living(target.id), ...fromDestination]);
}
