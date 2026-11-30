import type { Currency } from '@/shared/kernel/domain/currency';
import type { RouteId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';

/**
 * Modelo del informe del viaje (TV1-037, hexagonal §8.5). DTO puro: lo arma `GetTripReportQuery` con
 * los lectores y lo pintan los renderizadores (Word .doc HTML, HTML y la página de impresión para el
 * PDF, D-49). Contenido con paridad con `buildCompleteReportHtml` (legacy L11950-12143): cabecera,
 * portada, KPIs de ruta y presupuesto **estimado**, mapa, itinerario por persona, integrantes y países
 * pintados. No lleva gastos reales, pagos ni fondo (el legacy tampoco). Sin PII (ADR-007): de cada
 * integrante solo nombre, rol y estado.
 */
export interface TripReportModel {
  readonly tripId: TripId;
  readonly generatedAt: Instant;
  readonly header: ReportTripHeader;
  /** Ruta de agenda (**D-49**, la de Reservas, Agenda y Balance); `null` si el viaje no tiene paradas. */
  readonly route: ReportRoute | null;
  /** Portada (RN-07) o `null`. Se incrusta como `blob:`/`data:image` generado internamente (ADR-016). */
  readonly cover: Blob | null;
  /** PNG del mapa (`MapImageRenderer`) o `null` si no se pudo generar. */
  readonly mapImage: Blob | null;
}

/** Integrante tal como sale en el informe: sin documento, fecha de nacimiento, teléfono ni correo. */
export interface ReportMember {
  readonly name: string;
  readonly role: string;
  readonly status: 'confirmed' | 'pending' | 'inactive';
}

/** Cabecera del informe (legacy: título, fechas, integrantes mín–máx, estilo y moneda). */
export interface ReportTripHeader {
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly members: readonly ReportMember[];
  /** Moneda en que se muestran los importes (la del presupuesto del plan). */
  readonly currency: Currency;
  /** Estilo de presupuesto (Mochilero, Estándar, Confort) o `null`. */
  readonly budgetTier: string | null;
  /** Países pintados (RN-31), por nombre. */
  readonly paintedCountries: readonly string[];
}

/** Una fila del itinerario («Itinerario y presupuesto desglosado por persona»). */
export interface ReportStop {
  readonly name: string;
  readonly country: string;
  /** Transporte desde la parada anterior; `null` en la primera o si el tramo está cortado. */
  readonly transport: { readonly mode: string; readonly perPerson: Money } | null;
  readonly nights: number;
  readonly lodgingPerNight: Money;
  readonly foodPerDay: Money;
  readonly subtotalPerPerson: Money;
}

/** Ruta del informe con sus KPIs. Importes por persona, estimados (Presupuesto, TV1-030). */
export interface ReportRoute {
  readonly routeId: RouteId;
  readonly routeName: string;
  readonly countries: number;
  readonly distanceKm: number;
  readonly nights: number;
  readonly stops: readonly ReportStop[];
  readonly lodgingTotalPerPerson: Money;
  readonly foodTotalPerPerson: Money;
  readonly transportTotalPerPerson: Money;
  readonly totalPerPerson: Money;
}

/** Formatos que se descargan (D-49). El PDF sale de la impresión del navegador (`/imprimir/…`). */
export type ReportFormat = 'doc' | 'html';

/** Documento listo para descargar (nombre con fecha local, tipo MIME y contenido escapado). */
export interface ReportDocument {
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: string;
}
