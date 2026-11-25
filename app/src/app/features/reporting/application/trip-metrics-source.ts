import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Puerto de salida de reporting: métricas de los viajes del dispositivo, del más reciente al más
 * antiguo. S02: NoTripsYetMetricsSource (aún no hay viajes). S03: adaptador ACL sobre la public-api
 * de trips (y de planning y finance cuando existan).
 */
export abstract class TripMetricsSource {
  abstract list(): Promise<readonly TripMetrics[]>;
}
