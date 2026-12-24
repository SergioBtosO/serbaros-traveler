import type { DomainEventPublisher } from '@/shared/kernel/application/domain-event-publisher';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { ok, type Result } from '@/shared/kernel/domain/result';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import { LastSeen } from '@/shared/infrastructure/http/last-seen';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type {
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from '../../application/budget.use-cases';
import { PLAN_ERRORS } from '../../application/plan-errors';
import type { PlanChange, PlanEditor } from '../../application/plan-editor';
import type { AddRouteStop, MoveRouteStop } from '../../application/route-stop.use-cases';
import type { CreateRoute, RenameRoute } from '../../application/route.use-cases';
import type { ToggleCountry } from '../../application/toggle-country.use-case';
import type { UpdateRouteStyle } from '../../application/update-route-style.use-case';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import {
  AGENDA_ROUTE_CHANGED,
  addStop,
  editingRoute,
  moveStop,
  removeStop,
  renameRoute,
  setLegConnection,
  setStopNights,
  setStopTransport,
  type AgendaRouteChanged,
  type TripPlan,
} from '../../domain/trip-plan';
import { validateRouteStyle } from '../../domain/plan-settings';
import { DEFAULT_STOP_NIGHTS, visitNumber } from '../../domain/stop';
import { fromPaint, fromPlace, toPlan } from './plan-mapping';

type Input<T extends { execute(...args: never[]): unknown }> = Parameters<T['execute']>[0];
type Changed<T> = Promise<Result<PlanChange<T>, DomainError>>;
type OfStop<T = object> = T & { readonly tripId: TripId; readonly stopId: StopId };
interface At {
  readonly version: number;
  readonly path: { readonly tripId: TripId; readonly routeId: RouteId };
}

const ERRORS: ErrorContext = { conflict: PLAN_ERRORS.conflict, missing: PLAN_ERRORS.conflict };

/** Planes de los viajes de la cuenta. Cada cambio guardado se publica como los del dispositivo. */
export class AccountPlansApi {
  private readonly plans = new LastSeen<Schemas['TripPlan']>();
  private readonly editing = new Map<string, string>();

  constructor(
    private readonly api: AccountApi,
    private readonly editor: PlanEditor,
    private readonly events: DomainEventPublisher,
  ) {}

  get(tripId: TripId): Promise<TripPlan | null> {
    return this.api.query(tripId, () => this.load(tripId));
  }

  addStop = ({ tripId, place, paint, autoPaintCountry }: Input<AddRouteStop>) =>
    this.api.command(tripId, ERRORS, async (): ReturnType<AddRouteStop['execute']> => {
      const before = await this.seen(tripId);
      const { id: routeId } = editingRoute(before);
      // Mismas reglas que en el dispositivo: el error sale aquí con su nombre, sin gastar una petición.
      const valid = addStop(before, routeId, { id: 'nueva' as StopId, place, paint });
      if (!valid.ok) return valid;
      const paintCountry = !!autoPaintCountry && !before.paintedCountries[autoPaintCountry.key];
      const { data, ids } = await this.api.create(
        '/trips/{tripId}/plan/routes/{routeId}/stops',
        1,
        ([id]) => ({
          path: { tripId, routeId },
          version: before.meta.version,
          body: {
            id,
            place: fromPlace(place),
            paint: fromPaint(paint),
            nights: DEFAULT_STOP_NIGHTS,
            paintCountry,
          },
        }),
      );
      const plan = this.saved(data);
      const { stops } = editingRoute(plan);
      const index = stops.findIndex((s) => s.id === ids[0]);
      return ok({
        plan,
        value: {
          stopId: ids[0] as StopId,
          position: index + 1,
          visit: visitNumber(stops, index),
          paintedCountry: paintCountry,
        },
      });
    });

  removeStop = ({ tripId, stopId }: OfStop) =>
    this.edit(
      tripId,
      (plan, route) => removeStop(plan, route, stopId),
      ({ path, version }) =>
        this.api.change('delete', '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}', {
          path: { ...path, stopId },
          version,
        }),
    );

  moveStop = ({ tripId, stopId, toIndex }: Input<MoveRouteStop>) =>
    this.edit(
      tripId,
      (plan, route) => moveStop(plan, route, stopId, toIndex),
      ({ path, version }) =>
        this.api.change('put', '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}/position', {
          path: { ...path, stopId },
          version,
          body: { index: toIndex },
        }),
    );

  setNights = ({ tripId, stopId, nights }: OfStop<{ readonly nights: number }>) =>
    this.edit(
      tripId,
      (plan, route) => setStopNights(plan, route, stopId, nights),
      ({ path, version }) =>
        this.api.change('put', '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}/nights', {
          path: { ...path, stopId },
          version,
          body: { nights },
        }),
    );

  setTransport = ({ tripId, stopId, mode }: OfStop<{ readonly mode: TransportMode }>) =>
    this.edit(
      tripId,
      (plan, route) => setStopTransport(plan, route, stopId, mode),
      ({ path, version }) =>
        this.api.change('put', '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}/transport', {
          path: { ...path, stopId },
          version,
          body: { mode },
        }),
    );

  setLeg = ({ tripId, stopId, connected }: OfStop<{ readonly connected: boolean }>) =>
    this.edit(
      tripId,
      (plan, route) => setLegConnection(plan, route, stopId, connected),
      ({ path, version }) =>
        this.api.change(
          'put',
          '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}/leg-connection',
          { path: { ...path, stopId }, version, body: { connected } },
        ),
    );

  setRate = ({ tripId, stopId, kind, rate }: Input<SetCustomRate>) =>
    this.edit(tripId, null, ({ path, version }) =>
      this.api.change(
        'put',
        '/trips/{tripId}/plan/routes/{routeId}/stops/{stopId}/custom-rates/{rateKind}',
        { path: { ...path, stopId, rateKind: kind }, version, body: { rate } },
      ),
    );

  resetRates = ({ tripId }: { readonly tripId: TripId }) =>
    this.edit(tripId, null, (at) =>
      this.api.change('post', '/trips/{tripId}/plan/routes/{routeId}/reset-custom-rates', at),
    );

  setFreeStays = ({ tripId, stopIds, free }: Input<SetFreeStays>) =>
    this.edit(tripId, null, (at) =>
      this.api.change('put', '/trips/{tripId}/plan/routes/{routeId}/free-stays', {
        ...at,
        body: { stopIds, free },
      }),
    );

  setBudget = ({ tripId, tier, displayCurrency }: Input<SetBudgetSettings>) =>
    this.edit(tripId, null, ({ version }) =>
      this.api.change('put', '/trips/{tripId}/plan/budget-settings', {
        path: { tripId },
        version,
        body: { tier, displayCurrency },
      }),
    );

  setStyle = ({ tripId, style }: Input<UpdateRouteStyle>): Changed<null> => {
    const valid = validateRouteStyle(style);
    if (!valid.ok) return Promise.resolve(valid);
    return this.edit(tripId, null, ({ version }) =>
      this.api.change('put', '/trips/{tripId}/plan/route-style', {
        path: { tripId },
        version,
        body: valid.value,
      }),
    );
  };

  toggleCountry = ({ tripId, country, brush }: Input<ToggleCountry>) =>
    this.api.command(tripId, ERRORS, async (): ReturnType<ToggleCountry['execute']> => {
      const { meta } = await this.seen(tripId);
      const toggled = await this.api.change('post', '/trips/{tripId}/plan/toggle-country', {
        path: { tripId },
        version: meta.version,
        body: {
          countryKey: country.key,
          nameEs: country.nameEs,
          nameEn: country.nameEn,
          brush: fromPaint(brush),
        },
      });
      return ok({ plan: this.saved(toggled.plan), value: toggled.outcome });
    });

  clearMap = ({ tripId }: { readonly tripId: TripId }) =>
    this.api.command(tripId, ERRORS, async () => {
      const before = await this.seen(tripId);
      const route = editingRoute(before);
      const data = await this.api.change(
        'post',
        '/trips/{tripId}/plan/routes/{routeId}/clear-map',
        { path: { tripId, routeId: route.id }, version: before.meta.version },
      );
      return ok({
        plan: this.saved(data),
        value: {
          countries: Object.keys(before.paintedCountries).length,
          stops: route.stops.length,
        },
      });
    });

  // ------------------------------------------------------------ rutas

  /** La ruta nueva pasa a ser la que se edita: es una preferencia de esta persona y va aparte. */
  createRoute = ({ tripId, mode }: Input<CreateRoute>) =>
    this.api.command(tripId, ERRORS, async (): ReturnType<CreateRoute['execute']> => {
      const before = await this.seen(tripId);
      const { data, ids } = await this.api.create('/trips/{tripId}/plan/routes', 1, ([id]) => ({
        path: { tripId },
        version: before.meta.version,
        body: { id, copyFromRouteId: mode === 'copy' ? editingRoute(before).id : null },
      }));
      const id = ids[0] as RouteId;
      this.editing.set(tripId, id);
      // La ruta ya está creada; si esto falla, al volver a entrar se editará la de antes.
      await this.putEditing(tripId, id).catch(() => undefined);
      return ok({ plan: this.saved(data), value: id });
    });

  renameRoute = ({ tripId, routeId, name }: Input<RenameRoute>) =>
    this.edit(
      tripId,
      (plan) => renameRoute(plan, routeId, name),
      ({ version }) =>
        this.api.change('patch', '/trips/{tripId}/plan/routes/{routeId}', {
          path: { tripId, routeId },
          version,
          body: { name },
        }),
    );

  selectEditing = ({ tripId, routeId }: { readonly tripId: TripId; readonly routeId: RouteId }) =>
    this.api.command(tripId, ERRORS, async (): Changed<null> => {
      await this.seen(tripId);
      // Leyendo de la copia se puede mirar otra ruta; la elección no se guarda (TV2-022).
      if (!this.api.copying()) await this.putEditing(tripId, routeId);
      this.editing.set(tripId, routeId);
      const plan = await this.seen(tripId);
      this.editor.notify(plan);
      return ok({ plan, value: null });
    });

  setAgendaRoute = ({ tripId, routeId }: { readonly tripId: TripId; readonly routeId: RouteId }) =>
    this.api.command(tripId, ERRORS, async (): Changed<AgendaRouteChanged | null> => {
      const before = await this.seen(tripId);
      const { plan } = await this.api.change('put', '/trips/{tripId}/plan/agenda-route', {
        path: { tripId },
        version: before.meta.version,
        body: { routeId },
      });
      return ok(await this.agendaRouteResult(plan, before.agendaRouteId !== routeId));
    });

  deleteRoute = ({ tripId, routeId }: { readonly tripId: TripId; readonly routeId: RouteId }) =>
    this.api.command(tripId, ERRORS, async (): Changed<AgendaRouteChanged | null> => {
      const { meta } = await this.seen(tripId);
      const deleted = await this.api.change('delete', '/trips/{tripId}/plan/routes/{routeId}', {
        path: { tripId, routeId },
        version: meta.version,
      });
      return ok(await this.agendaRouteResult(deleted.plan, deleted.agendaRouteChanged));
    });

  // ------------------------------------------------------------ apoyo

  /**
   * `check` aplica la regla del dominio antes de enviar: el error sale con su nombre y sin petición. Se
   * edita la ruta que la persona tiene abierta.
   */
  private edit(
    tripId: TripId,
    check: ((plan: TripPlan, route: RouteId) => Result<TripPlan, DomainError>) | null,
    send: (at: At) => Promise<Schemas['TripPlan']>,
  ): Changed<null> {
    return this.api.command(tripId, ERRORS, async (): Changed<null> => {
      const before = await this.seen(tripId);
      const routeId = editingRoute(before).id;
      const checked = check?.(before, routeId);
      if (checked && !checked.ok) return checked;
      const data = await send({ version: before.meta.version, path: { tripId, routeId } });
      return ok({ plan: this.saved(data), value: null });
    });
  }

  private saved(value: Schemas['TripPlan']): TripPlan {
    const plan = this.note(value);
    this.editor.notify(plan);
    return plan;
  }

  private note(value: Schemas['TripPlan']): TripPlan {
    const newest = this.plans.note(value.tripId, value.version, value);
    return toPlan(newest, this.editing.get(value.tripId) ?? null);
  }

  private async load(tripId: TripId): Promise<TripPlan | null> {
    const path = { tripId };
    try {
      const [plan, state] = await Promise.all([
        this.api.read('/trips/{tripId}/plan', { path }),
        this.api.read('/trips/{tripId}/my-state', { path }),
      ]);
      if (!this.api.copying() || !this.editing.has(tripId)) {
        this.editing.set(tripId, state.editingRouteId);
      }
      return this.note(plan);
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.code !== 'TRIP_NOT_FOUND') throw cause;
      this.plans.forget(tripId);
      return null;
    }
  }

  private async seen(tripId: TripId): Promise<TripPlan> {
    const known = this.plans.get(tripId);
    if (known) return toPlan(known.value, this.editing.get(tripId) ?? null);
    const loaded = await this.load(tripId);
    if (!loaded)
      throw new ApiError('TRIP_NOT_FOUND', 404, { title: PLAN_ERRORS.tripNotFound().message });
    return loaded;
  }

  private putEditing(tripId: TripId, editingRouteId: RouteId) {
    return this.api.change('put', '/trips/{tripId}/my-state', {
      path: { tripId },
      body: { editingRouteId },
    });
  }

  /** El servidor ya ha retirado la aprobación; el evento hace que Reservas vuelva a leer su puerta. */
  private async agendaRouteResult(value: Schemas['TripPlan'], changed: boolean) {
    const plan = this.saved(value);
    if (!changed) return { plan, value: null };
    const event: AgendaRouteChanged = {
      type: AGENDA_ROUTE_CHANGED,
      tripId: plan.tripId,
      routeId: plan.agendaRouteId,
    };
    await this.events.publish(event);
    return { plan, value: event };
  }
}
