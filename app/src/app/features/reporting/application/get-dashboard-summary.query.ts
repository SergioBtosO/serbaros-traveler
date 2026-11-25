import {
  summarizeDashboard,
  type DashboardSummary,
  type TripMetrics,
} from '../domain/dashboard-summary';
import type { TravelerNameSource } from './traveler-name-source';
import type { TripMetricsSource } from './trip-metrics-source';

/** Resultado de la consulta del dashboard: saludo, KPI de Inicio y lista para Mis viajes. */
export interface DashboardView {
  readonly travelerName: string | null;
  readonly summary: DashboardSummary;
  readonly trips: readonly TripMetrics[];
}

/** Consulta GetDashboardSummaryQuery (P02, P03). */
export class GetDashboardSummaryQuery {
  constructor(
    private readonly source: TripMetricsSource,
    private readonly traveler: TravelerNameSource,
  ) {}

  async execute(): Promise<DashboardView> {
    const [trips, travelerName] = await Promise.all([
      this.source.list(),
      this.traveler.currentName(),
    ]);
    return { travelerName, summary: summarizeDashboard(trips), trips };
  }
}
