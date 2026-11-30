import type { TripId } from '@/shared/kernel/domain/ids';
import type {
  MapImageRenderer,
  ReportRouteReader,
  ReportTripReader,
  TripReportRenderer,
} from '../../application/report-ports';
import type { TripReportModel } from '../../application/trip-report-model';
import {
  NullMapImageRenderer,
  NullReportRouteReader,
  NullReportTripReader,
  NullTripReportRenderer,
} from './null-report-adapters';

describe('Adaptadores nulos de los informes (arranque de S06)', () => {
  const t1 = 't1' as TripId;

  it('sin viaje, sin ruta y sin mapa', async () => {
    const trips: ReportTripReader = new NullReportTripReader();
    const routes: ReportRouteReader = new NullReportRouteReader();
    const maps: MapImageRenderer = new NullMapImageRenderer();
    expect(await trips.read(t1)).toBeNull();
    expect(await routes.read(t1)).toBeNull();
    expect(await maps.renderPng(t1)).toBeNull();
  });

  it('el renderizador nulo no produce documentos', async () => {
    const renderer: TripReportRenderer = new NullTripReportRenderer();
    await expect(renderer.render({} as TripReportModel, 'doc')).rejects.toThrow('fase 2');
  });
});
