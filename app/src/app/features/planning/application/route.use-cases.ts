import type { Clock } from '@/shared/kernel/application/clock';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import {
  createRoute,
  deleteRoute,
  duplicateRoute,
  editingRoute,
  renameRoute,
  selectEditingRoute,
  setAgendaRoute,
  type AgendaRouteChanged,
  type TripPlan,
} from '../domain/trip-plan';
import { ACTIVITY } from './activity-notes';
import type { PlanChange, PlanEditor } from './plan-editor';

/**
 * Comandos de las rutas alternativas (TV1-028, P10, legacy `route-variants-bar`): como mucho 3 rutas
 * (RN-22); la **ruta de agenda** gobierna Reservas, Agenda y Balance y la **ruta en edición** es la del
 * Planificador (C2). `AgendaRouteChanged` lo consumirán Reservas y Agenda (S05).
 */

const withoutValue = (
  plan: Result<TripPlan, DomainError>,
): Result<PlanChange<null>, DomainError> =>
  plan.ok ? ok({ plan: plan.value, value: null }) : plan;

const withEvent = (
  result: Result<{ plan: TripPlan; event: AgendaRouteChanged | null }, DomainError>,
): Result<PlanChange<AgendaRouteChanged | null>, DomainError> =>
  result.ok ? ok({ plan: result.value.plan, value: result.value.event }) : result;

/**
 * Comando CreateRoute (legacy `createTripRoute`): una ruta vacía «Ruta N» o una copia de la ruta en
 * edición, con `StopId` nuevos (C7). La nueva pasa a ser la ruta en edición.
 */
export class CreateRoute {
  constructor(
    private readonly editor: PlanEditor,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly tripId: TripId;
    readonly mode: 'empty' | 'copy';
  }): Promise<Result<PlanChange<RouteId>, DomainError>> {
    const id = this.ids.next() as RouteId;
    const createdAt = this.clock.now();
    return this.editor.edit(
      input.tripId,
      (plan) => {
        if (input.mode === 'empty') {
          const created = createRoute(plan, { id, createdAt });
          return created.ok ? ok({ plan: created.value, value: id }) : created;
        }
        const copied = duplicateRoute(plan, editingRoute(plan).id, {
          id,
          createdAt,
          newStopId: () => this.ids.next() as StopId,
        });
        return copied.ok ? ok({ plan: copied.value.plan, value: id }) : copied;
      },
      (_, change) => ACTIVITY.routeCreated(change.plan, input.mode),
    );
  }
}

/** Comando RenameRoute (RN-23): hasta 40 caracteres; vacío da `ROUTE_NAME_REQUIRED`. */
export class RenameRoute {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly routeId: RouteId;
    readonly name: string;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => withoutValue(renameRoute(plan, input.routeId, input.name)),
      (before, change) => ACTIVITY.routeRenamed(before, change.plan, input.routeId),
    );
  }
}

/** Comando SelectEditingRoute: cambia la ruta del Planificador. No toca Reservas, Agenda ni Balance. */
export class SelectEditingRoute {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly routeId: RouteId;
  }): Promise<Result<PlanChange<null>, DomainError>> {
    return this.editor.edit(input.tripId, (plan) =>
      withoutValue(selectEditingRoute(plan, input.routeId)),
    );
  }
}

/** Comando SetAgendaRoute (RN-24): elige la ruta de Reservas, Agenda y Balance. */
export class SetAgendaRoute {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly routeId: RouteId;
  }): Promise<Result<PlanChange<AgendaRouteChanged | null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => withEvent(setAgendaRoute(plan, input.routeId)),
      (_, change) => ACTIVITY.agendaRouteChosen(change.plan, input.routeId),
    );
  }
}

/**
 * Comando DeleteRoute (RN-22, RN-25): nunca la única. Si era la de agenda, la agenda pasa a la primera
 * restante. La confirmación la pide la presentación (D-21).
 */
export class DeleteRoute {
  constructor(private readonly editor: PlanEditor) {}

  execute(input: {
    readonly tripId: TripId;
    readonly routeId: RouteId;
  }): Promise<Result<PlanChange<AgendaRouteChanged | null>, DomainError>> {
    return this.editor.edit(
      input.tripId,
      (plan) => withEvent(deleteRoute(plan, input.routeId)),
      (before) => ACTIVITY.routeDeleted(before, input.routeId),
    );
  }
}
