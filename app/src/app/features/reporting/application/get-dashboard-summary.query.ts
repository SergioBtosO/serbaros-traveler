import {
  summarizeDashboard,
  type DashboardSummary,
  type TripMetrics,
} from '../domain/dashboard-summary';
import type { TripMetricsSource } from './trip-metrics-source';

/** Resultado de la consulta del dashboard: KPI de Inicio y la lista completa para Mis viajes. */
export interface DashboardView {
  readonly summary: DashboardSummary;
  readonly trips: readonly TripMetrics[];
}

/** Consulta GetDashboardSummaryQuery (P02, P03). */
export class GetDashboardSummaryQuery {
  constructor(private readonly source: TripMetricsSource) {}

  async execute(): Promise<DashboardView> {
    const trips = await this.source.list();
    return { summary: summarizeDashboard(trips), trips };
  }
}
