import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { TripPlanRepository } from './application/trip-plan-repository';
import {
  GetPlanSummariesQuery,
  ImportTripPlan,
  RemoveTripPlan,
} from './application/trip-plan.use-cases';
import { DexieTripPlanRepository } from './infrastructure/dexie/dexie-trip-plan-repository';

/**
 * Composición DI de planning (S03: solo persistencia del plan y lo que otras features consumen).
 * El Planificador (mapa, rutas y paradas) llega en S04.
 */
export function providePlanningFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripPlanRepository, useClass: DexieTripPlanRepository },
    {
      provide: RemoveTripPlan,
      useFactory: (r: TripPlanRepository) => new RemoveTripPlan(r),
      deps: [TripPlanRepository],
    },
    {
      provide: ImportTripPlan,
      useFactory: (r: TripPlanRepository) => new ImportTripPlan(r),
      deps: [TripPlanRepository],
    },
    {
      provide: GetPlanSummariesQuery,
      useFactory: (r: TripPlanRepository) => new GetPlanSummariesQuery(r),
      deps: [TripPlanRepository],
    },
  ]);
}
