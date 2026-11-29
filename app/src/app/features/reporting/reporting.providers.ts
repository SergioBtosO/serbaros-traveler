import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetDashboardSummaryQuery } from './application/get-dashboard-summary.query';
import {
  DeleteTripFromDashboard,
  DuplicateTripFromDashboard,
  TripCatalog,
} from './application/trip-card-actions';
import { TravelerNameSource } from './application/traveler-name-source';
import { TripCoverSource } from './application/trip-cover-source';
import { TripMetricsSource } from './application/trip-metrics-source';
import { ProfileTravelerNameSource } from './infrastructure/profile-traveler-name-source';
import { TripsCatalog } from './infrastructure/trips-catalog';
import { TripsCoverSource } from './infrastructure/trips-cover-source';
import { TripsMetricsSource } from './infrastructure/trips-metrics-source';

/** Composición DI de reporting. Las métricas llegan por el ACL sobre trips y planning (S03). */
export function provideReportingFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripMetricsSource, useClass: TripsMetricsSource },
    { provide: TravelerNameSource, useClass: ProfileTravelerNameSource },
    {
      provide: GetDashboardSummaryQuery,
      useFactory: (source: TripMetricsSource, traveler: TravelerNameSource) =>
        new GetDashboardSummaryQuery(source, traveler),
      deps: [TripMetricsSource, TravelerNameSource],
    },
    { provide: TripCatalog, useClass: TripsCatalog },
    { provide: TripCoverSource, useClass: TripsCoverSource },
    {
      provide: DuplicateTripFromDashboard,
      useFactory: (c: TripCatalog) => new DuplicateTripFromDashboard(c),
      deps: [TripCatalog],
    },
    {
      provide: DeleteTripFromDashboard,
      useFactory: (c: TripCatalog) => new DeleteTripFromDashboard(c),
      deps: [TripCatalog],
    },
  ]);
}
