import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import { GetTripReportQuery } from './get-trip-report.query';
import { MapImageRenderer, ReportRouteReader, ReportTripReader } from './report-ports';
import { TripCoverSource } from './trip-cover-source';
import type { ReportRoute, ReportTripHeader } from './trip-report-model';

const TRIP = 't1' as TripId;

const header: ReportTripHeader = {
  title: 'Viaje de prueba',
  startDate: null,
  endDate: null,
  membersMin: 2,
  membersMax: 8,
  members: [{ name: 'Integrante 1', role: 'Viajero', status: 'confirmed' }],
  currency: 'EUR',
  budgetTier: null,
  paintedCountries: [],
};

class TripReader extends ReportTripReader {
  constructor(private readonly value: ReportTripHeader | null) {
    super();
  }
  read(): Promise<ReportTripHeader | null> {
    return Promise.resolve(this.value);
  }
}
class NoRoute extends ReportRouteReader {
  read(): Promise<ReportRoute | null> {
    return Promise.resolve(null);
  }
}
class FailingCover extends TripCoverSource {
  cover(): Promise<Blob | null> {
    return Promise.reject(new Error('sin portada'));
  }
}
class FailingMap extends MapImageRenderer {
  renderPng(): Promise<Blob | null> {
    return Promise.reject(new Error('sin mapa'));
  }
}

describe('GetTripReportQuery (arranque de S06, TV1-037)', () => {
  const clock = new FixedClock('2026-11-30T10:00:00.000Z');
  const query = (trip: ReportTripHeader | null) =>
    new GetTripReportQuery(
      new TripReader(trip),
      new NoRoute(),
      new FailingCover(),
      new FailingMap(),
      clock,
    );

  it('sin viaje no hay informe', async () => {
    expect(await query(null).execute(TRIP)).toBeNull();
  });

  it('arma el modelo sin portada ni mapa si fallan', async () => {
    expect(await query(header).execute(TRIP)).toEqual({
      tripId: TRIP,
      generatedAt: '2026-11-30T10:00:00.000Z',
      header,
      route: null,
      cover: null,
      mapImage: null,
    });
  });
});
