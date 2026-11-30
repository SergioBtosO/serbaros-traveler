import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { GetTripReportQuery } from './application/get-trip-report.query';
import {
  MapImageRenderer,
  ReportRouteReader,
  ReportTripReader,
  TripReportRenderer,
} from './application/report-ports';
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
import {
  NullMapImageRenderer,
  NullReportRouteReader,
  NullReportTripReader,
  NullTripReportRenderer,
} from './infrastructure/null/null-report-adapters';

/**
 * Composición DI de reporting. Las métricas llegan por el ACL sobre trips, planning y finance. Los
 * informes (TV1-037) tienen sus puertos con adaptadores nulos desde el arranque de S06; la fase 2 los
 * sustituye (ACL sobre trips y `GetAgendaRoutePlanQuery`, `SafeHtmlReportRenderer`, map-image).
 */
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
    { provide: ReportTripReader, useClass: NullReportTripReader },
    { provide: ReportRouteReader, useClass: NullReportRouteReader },
    { provide: MapImageRenderer, useClass: NullMapImageRenderer },
    { provide: TripReportRenderer, useClass: NullTripReportRenderer },
    {
      provide: GetTripReportQuery,
      useFactory: (
        t: ReportTripReader,
        r: ReportRouteReader,
        c: TripCoverSource,
        m: MapImageRenderer,
        clock: Clock,
      ) => new GetTripReportQuery(t, r, c, m, clock),
      deps: [ReportTripReader, ReportRouteReader, TripCoverSource, MapImageRenderer, Clock],
    },
  ]);
}
