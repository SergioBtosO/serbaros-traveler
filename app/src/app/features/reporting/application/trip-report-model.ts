import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';

/**
 * Modelo del informe del viaje (TV1-037, hexagonal §8.5). DTO puro: lo arma `GetTripReportQuery` con
 * los lectores y lo pintan los renderizadores (Word .doc HTML, HTML y la página de impresión para el
 * PDF, D-49). Contenido con paridad con `buildCompleteReportHtml` (legacy L11950-12143): cabecera,
 * portada, KPIs de ruta y presupuesto **estimado**, mapa, itinerario por persona, integrantes y países
 * pintados. Sin PII (ADR-007, D-07): de cada integrante solo nombre, rol y estado. Los textos (rol,
 * estilo, medio, categoría) llegan ya traducidos por los ACL.
 */
export interface TripReportModel {
  readonly tripId: TripId;
  readonly generatedAt: Instant;
  /** Fecha local del dispositivo (cabecera y nombre del archivo). */
  readonly generatedOn: LocalDate;
  readonly header: ReportTripHeader;
  /** Plan del viaje; `null` si aún no tiene (sin paradas ni países). */
  readonly plan: ReportPlanSection | null;
  /**
   * Finanzas reales. **D-49** las deja fuera del informe: el adaptador provisional responde `null` y
   * la sección no se pinta. Se conecta cuando se fusione finance-saldos y lo confirme el PO.
   */
  readonly finance: ReportFinanceSection | null;
  /** Portada (RN-07) o `null`. Se incrusta como `data:image` generado internamente (ADR-016). */
  readonly cover: Blob | null;
  /** PNG del mapa (`MapImageRenderer`) o `null` si no se pudo generar. */
  readonly mapImage: Blob | null;
}

/** Integrante tal como sale en el informe: sin documento, fecha de nacimiento, teléfono ni correo. */
export interface ReportMember {
  readonly name: string;
  /** Rol ya traducido («Organizador», «Viajero»…). */
  readonly role: string;
  readonly status: 'confirmed' | 'pending' | 'inactive';
}

/** Cabecera del informe (legacy: título, fechas e integrantes mín–máx). */
export interface ReportTripHeader {
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly membersMin: number;
  readonly membersMax: number;
  /** Moneda base del viaje: la del informe si el viaje aún no tiene plan. */
  readonly baseCurrency: Currency;
  readonly members: readonly ReportMember[];
}

/** País pintado (RN-31). */
export interface ReportCountry {
  readonly name: string;
  readonly color: string;
  /** Categoría ya traducida («Visitado», «Deseado»…). */
  readonly category: string;
}

/** Parte del plan: estilo, moneda, países pintados y la ruta de agenda. */
export interface ReportPlanSection {
  /** Moneda en que se muestran los importes (la del presupuesto del plan). */
  readonly currency: Currency;
  /** Estilo de presupuesto ya traducido (Mochilero, Estándar, Confort). */
  readonly budgetTier: string;
  readonly paintedCountries: readonly ReportCountry[];
  /** Países del atlas (porcentaje de países pintados). */
  readonly totalCountries: number;
  /** Ruta de agenda (**D-49**); `null` si no tiene paradas. */
  readonly route: ReportRoute | null;
}

/** Cómo se llega a una parada desde la anterior. */
export type ReportTransport =
  | { readonly kind: 'start' }
  | { readonly kind: 'disconnected' }
  | {
      readonly kind: 'leg';
      readonly mode: string;
      readonly km: number;
      readonly perPerson: Money;
    };

/** Una fila del itinerario («Itinerario y presupuesto desglosado por persona»). */
export interface ReportStop {
  readonly name: string;
  readonly country: string;
  readonly transport: ReportTransport;
  readonly nights: number;
  readonly lodging: Money;
  /** Tarifa por noche; `null` sin noches. */
  readonly lodgingPerNight: Money | null;
  readonly food: Money;
  /** Tarifa por día; `null` sin días de comida. */
  readonly foodPerDay: Money | null;
  readonly subtotal: Money;
}

/** Ruta del informe con sus KPIs. Importes por persona, estimados (Presupuesto, TV1-030). */
export interface ReportRoute {
  readonly routeName: string;
  readonly distanceKm: number;
  readonly nights: number;
  readonly connectedLegs: number;
  readonly stops: readonly ReportStop[];
  readonly lodgingTotal: Money;
  readonly avgLodgingPerNight: Money;
  readonly foodTotal: Money;
  readonly transportTotal: Money;
  readonly totalPerPerson: Money;
}

/** Finanzas reales del viaje (fuera del informe por D-49 mientras el PO no diga otra cosa). */
export interface ReportFinanceSection {
  readonly actualSpent: Money;
  readonly pendingToSettle: Money;
  readonly payments: number;
}

/** Lo que pinta el PNG del mapa (legacy `captureMapAsDataUrl`): sin importes ni PII. */
export interface ReportMap {
  /** Clave del país en el atlas → color. */
  readonly paintedCountries: ReadonlyMap<string, string>;
  readonly stops: readonly ReportMapStop[];
  /** Tramos conectados de la ruta de agenda (RN-29: los cortados no se dibujan). */
  readonly legs: readonly ReportMapLeg[];
  readonly routeColor: string;
  /** Marca: «Traveler by Serbaros • N países (P%) • C ciudades • K km». */
  readonly stats: {
    readonly countries: number;
    readonly totalCountries: number;
    readonly cities: number;
    readonly distanceKm: number;
  };
}

export interface ReportMapPoint {
  readonly lat: number;
  readonly lon: number;
}

export interface ReportMapStop extends ReportMapPoint {
  readonly label: string;
}

export interface ReportMapLeg {
  readonly from: ReportMapPoint;
  readonly to: ReportMapPoint;
  /** Medio del tramo (`TransportMode`), para el icono. */
  readonly mode: string;
}

/** Plan leído para el informe: la sección del documento y lo que necesita el mapa. */
export interface ReportPlanData {
  readonly section: ReportPlanSection;
  readonly map: ReportMap;
}

/** Formatos que se descargan (D-49). El PDF sale de la impresión del navegador (`/imprimir/…`). */
export type ReportFormat = 'doc' | 'html';

/** Documento generado por el renderizador: tipo MIME y contenido escapado. */
export interface RenderedReport {
  readonly mimeType: string;
  readonly content: string;
}

/** Países del atlas world-atlas 110m (legacy `state.countriesGeo.length || 177`). */
export const ATLAS_COUNTRY_COUNT = 177;
