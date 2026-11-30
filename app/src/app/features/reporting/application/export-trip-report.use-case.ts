import type { Clock } from '@/shared/kernel/application/clock';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { GetTripReportQuery } from './get-trip-report.query';
import { reportFileName } from './report-file-name';
import type {
  MapImageRenderer,
  ReportFileSaver,
  ReportPlanReader,
  TripReportRenderer,
} from './report-ports';
import type { ReportFormat } from './trip-report-model';

/** Resultado de una exportación, para el aviso de la UI. */
export type ExportOutcome =
  | { readonly kind: 'saved'; readonly fileName: string }
  /** El viaje ya no existe. */
  | { readonly kind: 'missing' }
  /** No hay nada que exportar (p. ej. el mapa sin plan) o no se pudo generar. */
  | { readonly kind: 'failed' };

const EXTENSIONS: Readonly<Record<ReportFormat, string>> = { doc: 'doc', html: 'html' };

/**
 * Caso de uso ExportTripReport (TV1-037, D-49): descarga el informe como Word (.doc HTML) o HTML, o
 * el PNG del mapa. El nombre lleva la fecha local. El PDF no pasa por aquí: es la impresión del
 * navegador de la página `imprimir/viajes/:tripId`.
 */
export class ExportTripReport {
  constructor(
    private readonly reports: GetTripReportQuery,
    private readonly renderer: TripReportRenderer,
    private readonly plans: ReportPlanReader,
    private readonly maps: MapImageRenderer,
    private readonly saver: ReportFileSaver,
    private readonly clock: Clock,
  ) {}

  async document(tripId: TripId, format: ReportFormat): Promise<ExportOutcome> {
    const model = await this.reports.execute(tripId);
    if (!model) return { kind: 'missing' };
    const rendered = await this.renderer.render(model, format);
    const name = reportFileName('informe', model.generatedOn, EXTENSIONS[format]);
    await this.saver.save({ name, mimeType: rendered.mimeType, content: rendered.content });
    return { kind: 'saved', fileName: name };
  }

  async mapImage(tripId: TripId): Promise<ExportOutcome> {
    const plan = await this.plans.read(tripId);
    if (!plan) return { kind: 'failed' };
    const png = await this.maps.renderPng(plan.map).catch(() => null);
    if (!png) return { kind: 'failed' };
    const name = reportFileName('mapa', this.clock.today(), 'png');
    await this.saver.save({ name, mimeType: 'image/png', content: png });
    return { kind: 'saved', fileName: name };
  }
}
