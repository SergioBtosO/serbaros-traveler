import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { CountryRef, PaintStyle } from '../domain/painted-country';
import type { Place } from '../domain/stop';
import { visitNumber } from '../domain/stop';
import {
  addStop,
  editingRoute,
  moveStop,
  removeStop,
  setLegConnection,
  setStopNights,
  setStopTransport,
  type TripPlan,
} from '../domain/trip-plan';
import { ACTIVITY } from './activity-notes';
import type { PlanChange, PlanEditor } from './plan-editor';

/**
 * Comandos de paradas de la **ruta en edición** (C2, TV1-027): añadir, quitar, reordenar y cambiar las
 * noches (TV1-027); transporte y tramos cortados (TV1-028). La ruta de agenda solo cambia si es la misma.
 */

const unchangedValue = (
  plan: Result<TripPlan, DomainError>,
): Result<PlanChange<null>, DomainError> =>
  plan.ok ? ok({ plan: plan.value, value: null }) : plan;

export interface AddRouteStopInput {
  readonly tripId: TripId;
  readonly place: Place;
  readonly paint: PaintStyle;
  /** RN-30, «Pintar país al añadir»: el país del lugar, o `null` si no se pinta o no se conoce. */
  readonly autoPaintCountry: CountryRef | null;
}

export interface AddedStop {
  readonly stopId: StopId;
  /** Posición en la ruta, desde 1 («Parada #n»). */
  readonly position: number;
  /** 1 la primera vez; 2 o más si la ciudad ya estaba en la ruta (RN-26). */
  readonly visit: number;
  /** El país se pintó al añadir (RN-30). */
  readonly paintedCountry: boolean;
}

/** Comando AddRouteStop (RN-26 a RN-28, RN-30, legacy `addCityPin`): parada al final, con 2 noches. */
export class AddRouteStop {
  constructor(
    private readonly editor: PlanEditor,
    private readonly ids: IdGenerator,
  ) {}

  execute(input: AddRouteStopInput): Promise<Result<PlanChange<AddedStop>, DomainError>> {
    const stopId = this.ids.next() as StopId;
    return this.editor.edit(
      input.tripId,
      (plan) => {
        const route = editingRoute(plan);
        const added = addStop(
          plan,
          route.id,
          { id: stopId, place: input.place, paint: input.paint },
          { autoPaintCountry: input.autoPaintCountry },
        );
        if (!added.ok) return added;
        const stops = editingRoute(added.value.plan).stops;
        return ok({
          plan: added.value.plan,
          value: {
            stopId,
            position: stops.length,
            visit: visitNumber(stops, stops.length - 1),
            paintedCountry: added.value.paintedCountry,
          },
        });
      },
      (_, change) => ACTIVITY.stopAdded(change.plan, stopId),
    );
  }
}

/** Comando RemoveRouteStop (legacy `removeCityById`). Sin confirmación, como el legacy. */
export class RemoveRouteStop {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => unchangedValue(removeStop(plan, editingRoute(plan).id, input.stopId)),
      (before) => ACTIVITY.stopRemoved(before, input.stopId),
    );
  }
}

/** Comando MoveRouteStop (legacy `moveCityOrder`): lleva la parada a la posición `toIndex` (0 = destino). */
export class MoveRouteStop {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
    readonly toIndex: number;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) =>
      unchangedValue(moveStop(plan, editingRoute(plan).id, input.stopId, input.toIndex)),
    );
  }
}

/**
 * Comando SetStopTransport (RN-27, RN-37, legacy `setStopTransport`): medio del tramo que llega a la
 * parada. Reconecta el tramo y borra su tarifa personalizada.
 */
export class SetStopTransport {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
    readonly mode: TransportMode;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) =>
        unchangedValue(setStopTransport(plan, editingRoute(plan).id, input.stopId, input.mode)),
      (_, change) => ACTIVITY.transportChanged(change.plan, input.stopId, input.mode),
    );
  }
}

/** Comando ToggleLegConnection (RN-29, legacy `toggleStopConnection`): corta o reconecta el tramo. */
export class SetLegConnection {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
    readonly connected: boolean;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) =>
      unchangedValue(setLegConnection(plan, editingRoute(plan).id, input.stopId, input.connected)),
    );
  }
}

/** Comando SetStopNights (RN-28): noches de la parada, entero ≥ 0. */
export class SetStopNights {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly stopId: StopId;
    readonly nights: number;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) =>
        unchangedValue(setStopNights(plan, editingRoute(plan).id, input.stopId, input.nights)),
      (_, change) => ACTIVITY.nightsChanged(change.plan, input.stopId, input.nights),
    );
  }
}
