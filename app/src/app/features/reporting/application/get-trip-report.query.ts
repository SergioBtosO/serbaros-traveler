import type { Clock } from '@/shared/kernel/application/clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import type {
  MapImageRenderer,
  ReportFinanceSource,
  ReportPlanReader,
  ReportTripReader,
} from './report-ports';
import type { TripCoverSource } from './trip-cover-source';
import type { TripReportModel } from './trip-report-model';

/**
 * Consulta GetTripReportQuery (TV1-037, hexagonal §8.5): arma el `TripReportModel` con los lectores.
 * Solo orquesta; no calcula nada. `null` si el viaje no existe. La portada, el mapa y las finanzas son
 * opcionales: si fallan, el informe sale sin ellos.
 */
export class GetTripReportQuery {
  constructor(
    private readonly trips: ReportTripReader,
    private readonly plans: ReportPlanReader,
    private readonly finance: ReportFinanceSource,
    private readonly covers: TripCoverSource,
    private readonly maps: MapImageRenderer,
    private readonly clock: Clock,
  ) {}

  async execute(tripId: TripId): Promise<TripReportModel | null> {
    const header = await this.trips.read(tripId);
    if (!header) return null;
    const [plan, finance, cover] = await Promise.all([
      this.plans.read(tripId),
      this.finance.read(tripId).catch(() => null),
      this.covers.cover(tripId).catch(() => null),
    ]);
    const mapImage = plan ? await this.maps.renderPng(plan.map).catch(() => null) : null;
    return {
      tripId,
      generatedAt: this.clock.now(),
      generatedOn: this.clock.today(),
      header,
      plan: plan?.section ?? null,
      finance,
      cover,
      mapImage,
    };
  }
}
