import { deviceOnly, type ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { DomainEventPublisher } from '@/shared/kernel/application/domain-event-publisher';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { GetAgendaRoutePlanQuery } from './application/agenda-route-plan.query';
import { AgendaRouteWork, HasAgendaRouteWorkQuery } from './application/agenda-route-work';
import { ConvertStopToOrigin } from './application/convert-stop-to-origin.use-case';
import {
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetGoal,
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from './application/budget.use-cases';
import { TravelRateCatalog } from './application/travel-rate-catalog';
import { TripOrigins } from './application/trip-origins';
import { Geocoder } from './application/geocoder';
import { GeocodingCache } from './application/geocoding-cache';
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
import { SearchPlacesQuery } from './application/search-places.query';
import { ClearMap, ToggleCountry } from './application/toggle-country.use-case';
import { UpdateRouteStyle } from './application/update-route-style.use-case';
import { PlanTripReader } from './application/plan-trip-reader';
import { TripPlanRepository } from './application/trip-plan-repository';
import { GetTripReadinessQuery } from './application/trip-readiness.query';
import {
  ClearSummaryActivity,
  GetSummaryActivityQuery,
} from './application/summary-activity.use-cases';
import {
  CopyTripPlan,
  GetAgendaStopsQuery,
  GetPlanSummariesQuery,
  GetTripPlanQuery,
  ImportTripPlan,
  RemoveTripPlan,
} from './application/trip-plan.use-cases';
import { BookingsAgendaRouteWork } from './infrastructure/acl/bookings-agenda-route-work';
import { TripsPlanTripReader } from './infrastructure/acl/trips-plan-trip-reader';
import { TripsTripOrigins } from './infrastructure/acl/trips-trip-origins';
import { CompositeGeocoder } from './infrastructure/geocoding/composite-geocoder';
import {
  FetchNominatimFeatureGate,
  NominatimFeatureGate,
} from './infrastructure/geocoding/nominatim-feature-gate';
import { StaticRateCatalog } from './infrastructure/rates/static-rate-catalog';
import { DexieGeocodingCache } from './infrastructure/dexie/dexie-geocoding-cache';
import { DexieTripPlanRepository } from './infrastructure/dexie/dexie-trip-plan-repository';

/**
 * Composición DI de planning: persistencia del plan, lo que otras features consumen (S03) y los
 * comandos del Planificador (S04). Va en el inyector diferido del shell, junto a trips (ADR-023).
 */
export function providePlanningFeature(
  decorate: ProviderDecorator = deviceOnly,
): EnvironmentProviders {
  return makeEnvironmentProviders(
    decorate([
      { provide: TripPlanRepository, useClass: DexieTripPlanRepository },
      { provide: GeocodingCache, useClass: DexieGeocodingCache },
      { provide: NominatimFeatureGate, useFactory: () => new FetchNominatimFeatureGate() },
      { provide: PlanTripReader, useClass: TripsPlanTripReader },
      {
        provide: Geocoder,
        useFactory: (cache: GeocodingCache, gate: NominatimFeatureGate) =>
          new CompositeGeocoder(cache, gate),
        deps: [GeocodingCache, NominatimFeatureGate],
      },
      { provide: TripOrigins, useClass: TripsTripOrigins },
      { provide: TravelRateCatalog, useClass: StaticRateCatalog },
      { provide: AgendaRouteWork, useClass: BookingsAgendaRouteWork },
      {
        provide: HasAgendaRouteWorkQuery,
        useFactory: (w: AgendaRouteWork) => new HasAgendaRouteWorkQuery(w),
        deps: [AgendaRouteWork],
      },
      {
        provide: SetBudgetSettings,
        useFactory: (e: PlanEditor) => new SetBudgetSettings(e),
        deps: [PlanEditor],
      },
      {
        provide: SetCustomRate,
        useFactory: (e: PlanEditor) => new SetCustomRate(e),
        deps: [PlanEditor],
      },
      {
        provide: SetFreeStays,
        useFactory: (e: PlanEditor) => new SetFreeStays(e),
        deps: [PlanEditor],
      },
      {
        provide: SetBudgetGoal,
        useFactory: (t: PlanTripReader) => new SetBudgetGoal(t),
        deps: [PlanTripReader],
      },
      {
        provide: ResetCustomRates,
        useFactory: (e: PlanEditor) => new ResetCustomRates(e),
        deps: [PlanEditor],
      },
      {
        provide: GetSummaryActivityQuery,
        useFactory: (t: PlanTripReader) => new GetSummaryActivityQuery(t),
        deps: [PlanTripReader],
      },
      {
        provide: ClearSummaryActivity,
        useFactory: (t: PlanTripReader) => new ClearSummaryActivity(t),
        deps: [PlanTripReader],
      },
      {
        provide: GetTripReadinessQuery,
        useFactory: (
          r: TripPlanRepository,
          t: PlanTripReader,
          c: TravelRateCatalog,
          clock: Clock,
          e: PlanEditor,
        ) => new GetTripReadinessQuery(r, t, c, clock, e),
        deps: [TripPlanRepository, PlanTripReader, TravelRateCatalog, Clock, PlanEditor],
      },
      {
        provide: GetBudgetContextQuery,
        useFactory: (t: PlanTripReader) => new GetBudgetContextQuery(t),
        deps: [PlanTripReader],
      },
      {
        provide: ConvertStopToOrigin,
        useFactory: (e: PlanEditor, o: TripOrigins, tx: TransactionRunner) =>
          new ConvertStopToOrigin(e, o, tx),
        deps: [PlanEditor, TripOrigins, TransactionRunner],
      },
      {
        provide: PlanEditor,
        useFactory: (
          r: TripPlanRepository,
          t: PlanTripReader,
          ids: IdGenerator,
          clock: Clock,
          log: ActivityLog,
        ) => new PlanEditor(r, t, ids, clock, log),
        deps: [TripPlanRepository, PlanTripReader, IdGenerator, Clock, ActivityLog],
      },
      {
        provide: ToggleCountry,
        useFactory: (e: PlanEditor) => new ToggleCountry(e),
        deps: [PlanEditor],
      },
      {
        provide: ClearMap,
        useFactory: (e: PlanEditor) => new ClearMap(e),
        deps: [PlanEditor],
      },
      {
        provide: AddRouteStop,
        useFactory: (e: PlanEditor, ids: IdGenerator) => new AddRouteStop(e, ids),
        deps: [PlanEditor, IdGenerator],
      },
      {
        provide: RemoveRouteStop,
        useFactory: (e: PlanEditor) => new RemoveRouteStop(e),
        deps: [PlanEditor],
      },
      {
        provide: MoveRouteStop,
        useFactory: (e: PlanEditor) => new MoveRouteStop(e),
        deps: [PlanEditor],
      },
      {
        provide: SetStopNights,
        useFactory: (e: PlanEditor) => new SetStopNights(e),
        deps: [PlanEditor],
      },
      {
        provide: SetStopTransport,
        useFactory: (e: PlanEditor) => new SetStopTransport(e),
        deps: [PlanEditor],
      },
      {
        provide: SetLegConnection,
        useFactory: (e: PlanEditor) => new SetLegConnection(e),
        deps: [PlanEditor],
      },
      {
        provide: CreateRoute,
        useFactory: (e: PlanEditor, ids: IdGenerator, clock: Clock) =>
          new CreateRoute(e, ids, clock),
        deps: [PlanEditor, IdGenerator, Clock],
      },
      {
        provide: RenameRoute,
        useFactory: (e: PlanEditor) => new RenameRoute(e),
        deps: [PlanEditor],
      },
      {
        provide: SelectEditingRoute,
        useFactory: (e: PlanEditor) => new SelectEditingRoute(e),
        deps: [PlanEditor],
      },
      {
        provide: SetAgendaRoute,
        useFactory: (e: PlanEditor, tx: TransactionRunner, ev: DomainEventPublisher) =>
          new SetAgendaRoute(e, tx, ev),
        deps: [PlanEditor, TransactionRunner, DomainEventPublisher],
      },
      {
        provide: UpdateRouteStyle,
        useFactory: (e: PlanEditor) => new UpdateRouteStyle(e),
        deps: [PlanEditor],
      },
      {
        provide: DeleteRoute,
        useFactory: (e: PlanEditor, tx: TransactionRunner, ev: DomainEventPublisher) =>
          new DeleteRoute(e, tx, ev),
        deps: [PlanEditor, TransactionRunner, DomainEventPublisher],
      },
      {
        provide: SearchPlacesQuery,
        useFactory: (g: Geocoder) => new SearchPlacesQuery(g),
        deps: [Geocoder],
      },
      {
        provide: RemoveTripPlan,
        useFactory: (r: TripPlanRepository) => new RemoveTripPlan(r),
        deps: [TripPlanRepository],
      },
      {
        provide: CopyTripPlan,
        useFactory: (r: TripPlanRepository, ids: IdGenerator) => new CopyTripPlan(r, ids),
        deps: [TripPlanRepository, IdGenerator],
      },
      {
        provide: ImportTripPlan,
        useFactory: (r: TripPlanRepository) => new ImportTripPlan(r),
        deps: [TripPlanRepository],
      },
      {
        provide: GetTripPlanQuery,
        useFactory: (r: TripPlanRepository, e: PlanEditor) => new GetTripPlanQuery(r, e),
        deps: [TripPlanRepository, PlanEditor],
      },
      {
        provide: GetAgendaStopsQuery,
        useFactory: (r: TripPlanRepository, e: PlanEditor) => new GetAgendaStopsQuery(r, e),
        deps: [TripPlanRepository, PlanEditor],
      },
      {
        provide: GetAgendaRoutePlanQuery,
        useFactory: (r: TripPlanRepository, c: TravelRateCatalog, e: PlanEditor) =>
          new GetAgendaRoutePlanQuery(r, c, e),
        deps: [TripPlanRepository, TravelRateCatalog, PlanEditor],
      },
      {
        provide: GetPlanSummariesQuery,
        useFactory: (r: TripPlanRepository, c: TravelRateCatalog, e: PlanEditor) =>
          new GetPlanSummariesQuery(r, c, e),
        deps: [TripPlanRepository, TravelRateCatalog, PlanEditor],
      },
    ]),
  );
}
