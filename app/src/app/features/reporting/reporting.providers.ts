import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetDashboardSummaryQuery } from './application/get-dashboard-summary.query';
import { TripMetricsSource } from './application/trip-metrics-source';
import { NoTripsYetMetricsSource } from './infrastructure/no-trips-yet-metrics-source';

/** Composición DI de reporting. S03 cambia NoTripsYetMetricsSource por el ACL sobre trips. */
export function provideReportingFeature(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TripMetricsSource, useClass: NoTripsYetMetricsSource },
    {
      provide: GetDashboardSummaryQuery,
      useFactory: (source: TripMetricsSource) => new GetDashboardSummaryQuery(source),
      deps: [TripMetricsSource],
    },
  ]);
}
