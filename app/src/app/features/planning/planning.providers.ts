import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { ToggleCountry } from './application/toggle-country.use-case';
import { PlanTripReader } from './application/plan-trip-reader';
import { TripPlanRepository } from './application/trip-plan-repository';
import {
  CopyTripPlan,
  GetPlanSummariesQuery,
  GetTripPlanQuery,
  ImportTripPlan,
  RemoveTripPlan,
} from './application/trip-plan.use-cases';
import { TripsPlanTripReader } from './infrastructure/acl/trips-plan-trip-reader';
import { DexieTripPlanRepository } from './infrastructure/dexie/dexie-trip-plan-repository';

/**
 * Composición DI de planning: persistencia del plan, lo que otras features consumen (S03) y los
 * comandos del Planificador (S04). Va en el inyector diferido del shell, junto a trips (ADR-023).
 */
export function providePlanningFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripPlanRepository, useClass: DexieTripPlanRepository },
    { provide: PlanTripReader, useClass: TripsPlanTripReader },
    {
      provide: ToggleCountry,
      useFactory: (r: TripPlanRepository, t: PlanTripReader, ids: IdGenerator, clock: Clock) =>
        new ToggleCountry(r, t, ids, clock),
      deps: [TripPlanRepository, PlanTripReader, IdGenerator, Clock],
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
      useFactory: (r: TripPlanRepository) => new GetTripPlanQuery(r),
      deps: [TripPlanRepository],
    },
    {
      provide: GetPlanSummariesQuery,
      useFactory: (r: TripPlanRepository) => new GetPlanSummariesQuery(r),
      deps: [TripPlanRepository],
    },
  ]);
}
