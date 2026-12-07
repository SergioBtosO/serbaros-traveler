import type { TripId } from '@/shared/kernel/domain/ids';
import type {
  RenderedReport,
  ReportFinanceSection,
  ReportFormat,
  ReportMap,
  ReportPlanData,
  ReportTripHeader,
  TripReportModel,
} from './trip-report-model';

/** Puertos de salida de los informes (TV1-037, hexagonal §8.5). */

/** Cabecera e integrantes (ACL sobre `GetTripQuery` de trips). Sin PII (D-07). */
export abstract class ReportTripReader {
  abstract read(tripId: TripId): Promise<ReportTripHeader | null>;
}

/**
 * Plan del informe: **siempre la ruta de agenda** (D-49, la de Reservas, Agenda y Balance), no la ruta
 * en edición del legacy. ACL sobre `GetReportPlanQuery` de planning. `null` si el viaje no tiene plan.
 */
export abstract class ReportPlanReader {
  abstract read(tripId: TripId): Promise<ReportPlanData | null>;
}

/**
 * Finanzas reales del viaje (ACL sobre la consulta de Balance de finance). `null` si aún no hay
 * gasto real ni pagos: la sección no se pinta.
 */
export abstract class ReportFinanceSource {
  abstract read(tripId: TripId): Promise<ReportFinanceSection | null>;
}

/**
 * MapImageRenderer: PNG del mapa del viaje (legacy `captureMapAsDataUrl`, L11878-11947). Lo implementa
 * `reporting/infrastructure/map-image/` (única carpeta de reporting donde se permite D3, ADR-004).
 * `null` si no se pudo generar.
 */
export abstract class MapImageRenderer {
  abstract renderPng(map: ReportMap): Promise<Blob | null>;
  renderSvg?(map: ReportMap): Promise<string | null>;
}

/**
 * TripReportRenderer: Word (.doc HTML, paridad) y HTML a partir del modelo (D-49). Lo implementa
 * `SafeHtmlReportRenderer` (ADR-016): escapa siempre y solo incrusta imágenes generadas internamente.
 */
export abstract class TripReportRenderer {
  abstract render(model: TripReportModel, format: ReportFormat): Promise<RenderedReport>;
}

/** Archivo listo para guardar. */
export interface ReportFile {
  readonly name: string;
  readonly mimeType: string;
  readonly content: string | Blob;
}

/** Guarda un archivo generado (en la web, una descarga). */
export abstract class ReportFileSaver {
  abstract save(file: ReportFile): Promise<void>;
}
