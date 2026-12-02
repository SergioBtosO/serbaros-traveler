import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import { sampleReport } from '../testing/report-fixtures';
import { ExportTripReport } from './export-trip-report.use-case';
import type { GetTripReportQuery } from './get-trip-report.query';
import {
  MapImageRenderer,
  ReportFileSaver,
  ReportPlanReader,
  TripReportRenderer,
  type ReportFile,
} from './report-ports';
import type {
  RenderedReport,
  ReportFormat,
  ReportMap,
  ReportPlanData,
  TripReportModel,
} from './trip-report-model';

const TRIP = 'trip-1' as TripId;
const MAP: ReportMap = {
  paintedCountries: new Map(),
  stops: [],
  legs: [],
  routeColor: '#38bdf8',
  stats: { countries: 0, totalCountries: 177, cities: 0, distanceKm: 0 },
};

class Reports {
  constructor(private readonly model: TripReportModel | null) {}
  execute(): Promise<TripReportModel | null> {
    return Promise.resolve(this.model);
  }
}
class Renderer extends TripReportRenderer {
  render(_model: TripReportModel, format: ReportFormat): Promise<RenderedReport> {
    return Promise.resolve({ mimeType: `mime/${format}`, content: `contenido ${format}` });
  }
}
class Plans extends ReportPlanReader {
  constructor(private readonly value: ReportPlanData | null) {
    super();
  }
  read(): Promise<ReportPlanData | null> {
    return Promise.resolve(this.value);
  }
}
class Maps extends MapImageRenderer {
  constructor(private readonly png: Blob | null) {
    super();
  }
  renderPng(): Promise<Blob | null> {
    return Promise.resolve(this.png);
  }
}
class Saver extends ReportFileSaver {
  readonly files: ReportFile[] = [];
  save(file: ReportFile): Promise<void> {
    this.files.push(file);
    return Promise.resolve();
  }
}

describe('ExportTripReport (TV1-037)', () => {
  // Fecha local del reloj: el nombre del archivo no usa la UTC del legacy.
  const clock = new FixedClock('2026-11-30T23:30:00.000-05:00');
  const plan: ReportPlanData = { section: sampleReport().plan!, map: MAP };

  function make(model: TripReportModel | null, png: Blob | null = new Blob(['png'])) {
    const saver = new Saver();
    const useCase = new ExportTripReport(
      new Reports(model) as unknown as GetTripReportQuery,
      new Renderer(),
      new Plans(model ? plan : null),
      new Maps(png),
      saver,
      clock,
    );
    return { useCase, saver };
  }

  it('descarga el Word y el HTML con la fecha local del informe', async () => {
    const { useCase, saver } = make(sampleReport());
    expect(await useCase.document(TRIP, 'doc')).toEqual({
      kind: 'saved',
      fileName: 'serbaros-traveler-informe-2026-11-30.doc',
    });
    await useCase.document(TRIP, 'html');
    expect(saver.files).toEqual([
      {
        name: 'serbaros-traveler-informe-2026-11-30.doc',
        mimeType: 'mime/doc',
        content: 'contenido doc',
      },
      {
        name: 'serbaros-traveler-informe-2026-11-30.html',
        mimeType: 'mime/html',
        content: 'contenido html',
      },
    ]);
  });

  it('sin viaje no descarga nada', async () => {
    const { useCase, saver } = make(null);
    expect(await useCase.document(TRIP, 'doc')).toEqual({ kind: 'missing' });
    expect(saver.files).toEqual([]);
  });

  it('descarga el PNG del mapa', async () => {
    const png = new Blob(['png'], { type: 'image/png' });
    const { useCase, saver } = make(sampleReport(), png);
    expect(await useCase.mapImage(TRIP)).toEqual({
      kind: 'saved',
      fileName: `serbaros-traveler-mapa-${clock.today()}.png`,
    });
    expect(saver.files[0]).toMatchObject({ mimeType: 'image/png', content: png });
  });

  it('si el mapa no se genera, avisa y no descarga', async () => {
    const { useCase, saver } = make(sampleReport(), null);
    expect(await useCase.mapImage(TRIP)).toEqual({ kind: 'failed' });
    expect(saver.files).toEqual([]);
  });
});
