import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  GetAgendaRoutePlanQuery,
  GetReportPlanQuery,
  GetTripPlanQuery,
} from '@/features/planning/public-api';
import { Clock } from '@/shared/kernel/application/clock';
import { GetTripReportQuery } from './application/get-trip-report.query';
import { ExportTripReport } from './application/export-trip-report.use-case';
import {
  MapImageRenderer,
  ReportFileSaver,
  ReportFinanceSource,
  ReportPlanReader,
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
import { FinanceReportFinanceSource } from './infrastructure/acl/report-finance-source';
import { PlanningReportPlanReader } from './infrastructure/acl/report-plan-reader';
import { TripsReportTripReader } from './infrastructure/acl/report-trip-reader';
import { BrowserReportFileSaver } from './infrastructure/browser-report-file-saver';
import {
  LazyMapImageRenderer,
  LazyTripReportRenderer,
} from './infrastructure/lazy-report-adapters';

/**
 * Composición DI de reporting. Las métricas llegan por el ACL sobre trips, planning y finance. Los
 * informes (TV1-037) leen trips y planning por sus ACL, renderizan con `SafeHtmlReportRenderer`
 * (ADR-016) y el PNG del mapa con D3 en `infrastructure/map-image/` (ADR-004), ambos en diferido.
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
    // Informes (TV1-037): ACL sobre trips (sin PII, D-07) y planning (ruta de agenda, D-49). Los
    // renderizadores se cargan en diferido (ADR-023). Finanzas: ACL sobre la consulta real de Balance.
    {
      provide: GetReportPlanQuery,
      useFactory: (plans: GetTripPlanQuery, agenda: GetAgendaRoutePlanQuery) =>
        new GetReportPlanQuery(plans, agenda),
      deps: [GetTripPlanQuery, GetAgendaRoutePlanQuery],
    },
    { provide: ReportTripReader, useClass: TripsReportTripReader },
    { provide: ReportPlanReader, useClass: PlanningReportPlanReader },
    { provide: ReportFinanceSource, useClass: FinanceReportFinanceSource },
    { provide: MapImageRenderer, useClass: LazyMapImageRenderer },
    { provide: TripReportRenderer, useClass: LazyTripReportRenderer },
    { provide: ReportFileSaver, useClass: BrowserReportFileSaver },
    {
      provide: GetTripReportQuery,
      useFactory: (
        t: ReportTripReader,
        p: ReportPlanReader,
        f: ReportFinanceSource,
        c: TripCoverSource,
        m: MapImageRenderer,
        clock: Clock,
      ) => new GetTripReportQuery(t, p, f, c, m, clock),
      deps: [
        ReportTripReader,
        ReportPlanReader,
        ReportFinanceSource,
        TripCoverSource,
        MapImageRenderer,
        Clock,
      ],
    },
    {
      provide: ExportTripReport,
      useFactory: (
        q: GetTripReportQuery,
        r: TripReportRenderer,
        p: ReportPlanReader,
        m: MapImageRenderer,
        s: ReportFileSaver,
        clock: Clock,
      ) => new ExportTripReport(q, r, p, m, s, clock),
      deps: [
        GetTripReportQuery,
        TripReportRenderer,
        ReportPlanReader,
        MapImageRenderer,
        ReportFileSaver,
        Clock,
      ],
    },
  ]);
}
