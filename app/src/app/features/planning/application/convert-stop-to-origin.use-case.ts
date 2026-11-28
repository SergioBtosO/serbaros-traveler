import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { editingRoute, removeStop, type TripPlan } from '../domain/trip-plan';
import { ACTIVITY } from './activity-notes';
import type { PlanEditor } from './plan-editor';
import type { TripOrigins, TripOriginsSnapshot } from './trip-origins';

/** Error que deshace la transacción y lleva el error de dominio. */
class ConvertError extends Error {
  constructor(readonly error: DomainError) {
    super(error.code);
  }
}

/**
 * Comando ConvertStopToOrigin (TV1-029, legacy `convertStopToOrigin`, l. 13664): la parada sale de la
 * ruta en edición y su ciudad pasa a ser un origen del viaje, si no lo era ya (RN-15). Las dos
 * escrituras van en una transacción. Si era el destino, la siguiente parada pasa a serlo (RN-17).
 */
export class ConvertStopToOrigin {
  constructor(
    private readonly editor: PlanEditor,
    private readonly origins: TripOrigins,
    private readonly tx: TransactionRunner,
  ) {}

  async execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
  }): Promise<Result<{ plan: TripPlan; origins: TripOriginsSnapshot }, DomainError>> {
    try {
      return ok(
        await this.tx.run(async () => {
          const changed = await this.editor.edit(
            input.tripId,
            (plan) => {
              const route = editingRoute(plan);
              const removed = removeStop(plan, route.id, input.stopId);
              // `removeStop` ya falla con STOP_NOT_FOUND si la parada no está en la ruta.
              const stop = route.stops.find((s) => s.id === input.stopId)!;
              return removed.ok ? ok({ plan: removed.value, value: stop }) : removed;
            },
            (before) => ACTIVITY.stopConverted(before, input.stopId),
          );
          if (!changed.ok) throw new ConvertError(changed.error);
          const { place } = changed.value.value;
          const added = await this.origins.add(input.tripId, {
            name: place.name,
            countryName: place.countryNameEs,
            point: place.point,
          });
          // RN-15: si la ciudad ya era un origen, basta con quitar la parada (legacy).
          if (!added.ok && added.error.code !== 'ORIGIN_DUPLICATED')
            throw new ConvertError(added.error);
          const origins = added.ok ? added.value : await this.origins.snapshot(input.tripId);
          if (!origins) throw new ConvertError({ code: 'TRIP_NOT_FOUND', message: 'Sin viaje' });
          return { plan: changed.value.plan, origins };
        }),
      );
    } catch (cause) {
      if (cause instanceof ConvertError) return err(cause.error);
      throw cause;
    }
  }
}
