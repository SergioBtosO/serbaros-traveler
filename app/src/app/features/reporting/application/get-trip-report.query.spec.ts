import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import { GetTripReportQuery } from './get-trip-report.query';
import {
  MapImageRenderer,
  ReportFinanceSource,
  ReportPlanReader,
  ReportTripReader,
} from './report-ports';
import { TripCoverSource } from './trip-cover-source';
import type {
  ReportFinanceSection,
  ReportMap,
  ReportPlanData,
  ReportTripHeader,
} from './trip-report-model';

const TRIP = 't1' as TripId;

const REPORT_HEADER: ReportTripHeader = {
  title: 'Viaje de prueba',
  startDate: null,
  endDate: null,
  membersMin: 2,
  membersMax: 8,
  baseCurrency: 'EUR',
  members: [{ name: 'Integrante 1', role: 'Viajero', status: 'confirmed' }],
};

const MAP: ReportMap = {
  paintedCountries: new Map(),
  stops: [],
  legs: [],
  routeColor: '#38bdf8',
  stats: { countries: 0, totalCountries: 177, cities: 0, distanceKm: 0 },
};

const PLAN: ReportPlanData = {
  section: {
    currency: 'EUR',
    budgetTier: 'Estándar',
    paintedCountries: [],
    totalCountries: 177,
    route: null,
  },
  map: MAP,
};

class TripReader extends ReportTripReader {
  constructor(private readonly value: ReportTripHeader | null) {
    super();
  }
  read(): Promise<ReportTripHeader | null> {
    return Promise.resolve(this.value);
  }
}
class PlanReader extends ReportPlanReader {
  constructor(private readonly value: ReportPlanData | null) {
    super();
  }
  read(): Promise<ReportPlanData | null> {
    return Promise.resolve(this.value);
  }
}
class FailingFinance extends ReportFinanceSource {
  read(): Promise<ReportFinanceSection | null> {
    return Promise.reject(new Error('sin finanzas'));
  }
}
class FailingCover extends TripCoverSource {
  cover(): Promise<Blob | null> {
    return Promise.reject(new Error('sin portada'));
  }
}
class RecordingMap extends MapImageRenderer {
  readonly calls: ReportMap[] = [];
  constructor(private readonly fail = false) {
    super();
  }
  renderPng(map: ReportMap): Promise<Blob | null> {
    this.calls.push(map);
    return this.fail ? Promise.reject(new Error('sin mapa')) : Promise.resolve(new Blob(['png']));
  }
}

describe('GetTripReportQuery (TV1-037)', () => {
  const clock = new FixedClock('2026-11-30T10:00:00.000Z');
  const query = (
    trip: ReportTripHeader | null,
    plan: ReportPlanData | null,
    map = new RecordingMap(),
  ) =>
    new GetTripReportQuery(
      new TripReader(trip),
      new PlanReader(plan),
      new FailingFinance(),
      new FailingCover(),
      map,
      clock,
    );

  it('sin viaje no hay informe', async () => {
    expect(await query(null, PLAN).execute(TRIP)).toBeNull();
  });

  it('arma el modelo con la fecha local; sin portada, mapa ni finanzas si fallan', async () => {
    expect(await query(REPORT_HEADER, PLAN, new RecordingMap(true)).execute(TRIP)).toEqual({
      tripId: TRIP,
      generatedAt: '2026-11-30T10:00:00.000Z',
      generatedOn: clock.today(),
      header: REPORT_HEADER,
      plan: PLAN.section,
      finance: null,
      cover: null,
      mapImage: null,
    });
  });

  it('pinta el mapa con lo que da el plan', async () => {
    const map = new RecordingMap();
    const model = await query(REPORT_HEADER, PLAN, map).execute(TRIP);
    expect(map.calls).toEqual([MAP]);
    expect(model!.mapImage).toBeInstanceOf(Blob);
  });

  it('sin plan no hay mapa ni ruta', async () => {
    const map = new RecordingMap();
    const model = await query(REPORT_HEADER, null, map).execute(TRIP);
    expect(model).toMatchObject({ plan: null, mapImage: null });
    expect(map.calls).toEqual([]);
  });
});
