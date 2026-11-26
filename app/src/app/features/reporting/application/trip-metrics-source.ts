import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Puerto de salida de reporting: métricas de los viajes del dispositivo, del más reciente al más
 * antiguo. Adaptador: TripsMetricsSource, ACL sobre las public-api de trips y planning (finance se
 * suma en S06).
 */
export abstract class TripMetricsSource {
  abstract list(): Promise<readonly TripMetrics[]>;
}
