import type { Clock } from '@/shared/kernel/application/clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { MapImageRenderer, ReportRouteReader, ReportTripReader } from './report-ports';
import type { TripCoverSource } from './trip-cover-source';
import type { TripReportModel } from './trip-report-model';

/**
 * Consulta GetTripReportQuery (TV1-037, hexagonal §8.5): arma el `TripReportModel` con los lectores.
 * Solo orquesta; no calcula nada. `null` si el viaje no existe. La portada y el mapa son opcionales: si
 * fallan, el informe sale sin ellos.
 */
export class GetTripReportQuery {
  constructor(
    private readonly trips: ReportTripReader,
    private readonly routes: ReportRouteReader,
    private readonly covers: TripCoverSource,
    private readonly maps: MapImageRenderer,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId): Promise<TripReportModel | null> {
    const header = await this.trips.read(tripId);
    if (!header) return null;
    const [route, cover, mapImage] = await Promise.all([
      this.routes.read(tripId),
      this.covers.cover(tripId).catch(() => null),
      this.maps.renderPng(tripId).catch(() => null),
    ]);
    return { tripId, generatedAt: this.clock.now(), header, route, cover, mapImage };
  }
}
