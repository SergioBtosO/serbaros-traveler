import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetDashboardSummaryQuery } from './application/get-dashboard-summary.query';
import { TravelerNameSource } from './application/traveler-name-source';
import { TripMetricsSource } from './application/trip-metrics-source';
import { NoTripsYetMetricsSource } from './infrastructure/no-trips-yet-metrics-source';
import { ProfileTravelerNameSource } from './infrastructure/profile-traveler-name-source';

/** Composición DI de reporting. S03 cambia NoTripsYetMetricsSource por el ACL sobre trips. */
export function provideReportingFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripMetricsSource, useClass: NoTripsYetMetricsSource },
    { provide: TravelerNameSource, useClass: ProfileTravelerNameSource },
    {
      provide: GetDashboardSummaryQuery,
      useFactory: (source: TripMetricsSource, traveler: TravelerNameSource) =>
        new GetDashboardSummaryQuery(source, traveler),
      deps: [TripMetricsSource, TravelerNameSource],
    },
  ]);
}
