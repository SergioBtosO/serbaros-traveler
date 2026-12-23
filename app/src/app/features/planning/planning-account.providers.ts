import { AccountApi } from '@/shared/infrastructure/http/account-api';
import {
  commandRoute,
  portRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { DomainEventPublisher } from '@/shared/kernel/application/domain-event-publisher';
import {
  ResetCustomRates,
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from './application/budget.use-cases';
import { ConvertStopToOrigin } from './application/convert-stop-to-origin.use-case';
import { PlanEditor } from './application/plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetLegConnection,
  SetStopNights,
  SetStopTransport,
} from './application/route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from './application/route.use-cases';
import { ClearMap, ToggleCountry } from './application/toggle-country.use-case';
import { TripOrigins } from './application/trip-origins';
import { TripPlanRepository } from './application/trip-plan-repository';
import { CopyTripPlan, ImportTripPlan, RemoveTripPlan } from './application/trip-plan.use-cases';
import { UpdateRouteStyle } from './application/update-route-style.use-case';
import { AccountPlansApi } from './infrastructure/http/account-plans-api';
import {
  convertStopToOrigin,
  updateOriginAndResidents,
} from './infrastructure/http/account-origins';

/**
 * Planes de los viajes de la cuenta (TV2-011). **No se compone todavía**: lo activa la historia de acceso
 * con `providePlanningFeature(withPlanningAccount)`.
 */
export const PLANNING_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountPlansApi,
      useFactory: (api: AccountApi, editor: PlanEditor, events: DomainEventPublisher) =>
        new AccountPlansApi(api, editor, events),
      deps: [AccountApi, PlanEditor, DomainEventPublisher],
    },
  ],
  routes: [
    portRoute(TripPlanRepository, (c) => ({ get: (id) => c.get(AccountPlansApi).get(id) }), {
      across: (c) => ({
        getMany: async (tripIds) => {
          const accounts = c.get(AccountTrips);
          const own = tripIds.filter((id) => !accounts.has(id));
          const remote = tripIds.filter((id) => accounts.has(id));
          const [local, plans] = await Promise.all([
            c.local.getMany(own),
            Promise.all(remote.map((id) => c.get(AccountPlansApi).get(id))),
          ]);
          return [...local, ...plans.filter((plan) => plan !== null)];
        },
      }),
    }),
    commandRoute(AddRouteStop, (c) => (i) => c.get(AccountPlansApi).addStop(i)),
    commandRoute(RemoveRouteStop, (c) => (i) => c.get(AccountPlansApi).removeStop(i)),
    commandRoute(MoveRouteStop, (c) => (i) => c.get(AccountPlansApi).moveStop(i)),
    commandRoute(SetStopNights, (c) => (i) => c.get(AccountPlansApi).setNights(i)),
    commandRoute(SetStopTransport, (c) => (i) => c.get(AccountPlansApi).setTransport(i)),
    commandRoute(SetLegConnection, (c) => (i) => c.get(AccountPlansApi).setLeg(i)),
    commandRoute(SetCustomRate, (c) => (i) => c.get(AccountPlansApi).setRate(i)),
    commandRoute(ResetCustomRates, (c) => (i) => c.get(AccountPlansApi).resetRates(i)),
    commandRoute(SetFreeStays, (c) => (i) => c.get(AccountPlansApi).setFreeStays(i)),
    commandRoute(SetBudgetSettings, (c) => (i) => c.get(AccountPlansApi).setBudget(i)),
    commandRoute(UpdateRouteStyle, (c) => (i) => c.get(AccountPlansApi).setStyle(i)),
    commandRoute(ToggleCountry, (c) => (i) => c.get(AccountPlansApi).toggleCountry(i)),
    commandRoute(ClearMap, (c) => (i) => c.get(AccountPlansApi).clearMap(i)),
    commandRoute(CreateRoute, (c) => (i) => c.get(AccountPlansApi).createRoute(i)),
    commandRoute(RenameRoute, (c) => (i) => c.get(AccountPlansApi).renameRoute(i)),
    commandRoute(SelectEditingRoute, (c) => (i) => c.get(AccountPlansApi).selectEditing(i)),
    commandRoute(SetAgendaRoute, (c) => (i) => c.get(AccountPlansApi).setAgendaRoute(i)),
    commandRoute(DeleteRoute, (c) => (i) => c.get(AccountPlansApi).deleteRoute(i)),
    // Escriben en dos agregados: en el dispositivo es una transacción y en la cuenta, dos peticiones.
    portRoute(TripOrigins, (c) => ({
      snapshot: (tripId) => c.local.snapshot(tripId),
      add: (tripId, place) => c.local.add(tripId, place),
      remove: (tripId, originId) => c.local.remove(tripId, originId),
      update: updateOriginAndResidents(c.get),
    })),
    commandRoute(ConvertStopToOrigin, (c) =>
      convertStopToOrigin(c.get(TripPlanRepository), c.get(TripOrigins), (i) =>
        c.get(AccountPlansApi).removeStop(i),
      ),
    ),
  ],
  // Copiar, importar y borrar un viaje del dispositivo van en una transacción.
  unrouted: [CopyTripPlan, ImportTripPlan, RemoveTripPlan],
};

export const withPlanningAccount = withAccount(PLANNING_ACCOUNT);
