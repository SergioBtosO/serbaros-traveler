import type { TripId } from '@/shared/kernel/domain/ids';
import type {
  ReportDocument,
  ReportFormat,
  ReportRoute,
  ReportTripHeader,
  TripReportModel,
} from './trip-report-model';

/**
 * Puertos de salida de los informes (TV1-037, hexagonal §8.5). Los adaptadores del arranque de S06
 * (`infrastructure/null/`) responden vacío; la fase 2 (sesión reporting) escribe los ACL y los
 * renderizadores reales.
 */

/** Cabecera e integrantes (ACL sobre `GetTripQuery` de trips y el plan de planning). Sin PII. */
export abstract class ReportTripReader {
  abstract read(tripId: TripId): Promise<ReportTripHeader | null>;
}

/**
 * Ruta del informe: **siempre la ruta de agenda** (D-49, la de Reservas, Agenda y Balance), no la ruta
 * en edición del legacy. ACL sobre `GetAgendaRoutePlanQuery` de planning.
 */
export abstract class ReportRouteReader {
  abstract read(tripId: TripId): Promise<ReportRoute | null>;
}

/**
 * MapImageRenderer: PNG del mapa del viaje (legacy `captureMapAsDataUrl`, L11878-11947). Lo implementa
 * `reporting/infrastructure/map-image/` (única carpeta de reporting donde se permite D3, DR del
 * motor del mapa, ADR-004). `null` si no se pudo generar.
 */
export abstract class MapImageRenderer {
  abstract renderPng(tripId: TripId): Promise<Blob | null>;
}

/**
 * TripReportRenderer: Word (.doc HTML, paridad) y HTML a partir del modelo (D-49). Lo implementa
 * `SafeHtmlReportRenderer` (ADR-016): escapa siempre y solo acepta imágenes `blob:`/`data:image`
 * generadas internamente.
 */
export abstract class TripReportRenderer {
  abstract render(model: TripReportModel, format: ReportFormat): Promise<ReportDocument>;
}
