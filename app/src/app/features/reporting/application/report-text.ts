import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { Money } from '@/shared/kernel/domain/money';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type {
  ReportMember,
  ReportTransport,
  ReportTripHeader,
  TripReportModel,
} from './trip-report-model';

/**
 * Textos del informe, comunes al documento descargable (`SafeHtmlReportRenderer`) y a la página de
 * impresión, para que Word, HTML y PDF digan lo mismo. Importes con `formatAmount` (**D-50**). Son
 * texto plano: quien los pinta los escapa.
 */

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

const KM = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });

/** «30 de noviembre de 2026» (legacy `toLocaleDateString('es-ES', { month: 'long' })`). */
export function longDate(date: LocalDate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} de ${MONTHS[(m ?? 1) - 1]} de ${y}`;
}

/** «30 nov 2026» (legacy `formatShortDateEs`). */
export function shortDate(date: LocalDate): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]!.slice(0, 3)} ${y}`;
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Color para pintar (chip de país, línea del mapa): solo hexadecimales; cualquier otra cosa cae al
 * gris. Fuente única para el documento descargable, la página de impresión y el PNG.
 */
export const safeColor = (color: string, fallback = '#94a3b8'): string =>
  HEX_COLOR.test(color) ? color : fallback;

export const km = (value: number): string => `${KM.format(value)} km`;
export const amount = (value: Money): string => formatAmount(value);

/** «2 integrantes» o «2–8 integrantes». */
export function membersRange(header: ReportTripHeader): string {
  return header.membersMin === header.membersMax
    ? `${header.membersMin} integrantes`
    : `${header.membersMin}–${header.membersMax} integrantes`;
}

/** Subtítulo de la cabecera: fechas (si las hay) e integrantes. */
export function subtitle(header: ReportTripHeader): string {
  const dates =
    header.startDate && header.endDate
      ? `${shortDate(header.startDate)} – ${shortDate(header.endDate)}`
      : 'Fechas por definir';
  return `${dates} • ${membersRange(header)}`;
}

/** Celda «Transporte desde parada anterior» (legacy L11970-11984). */
export function transportText(transport: ReportTransport): string {
  switch (transport.kind) {
    case 'start':
      return 'Inicio de ruta';
    case 'disconnected':
      return 'Tramo independiente';
    default:
      return `${transport.mode} (${km(transport.km)}) — ${amount(transport.perPerson)}`;
  }
}

export const STATUS_TEXT: Readonly<Record<ReportMember['status'], string>> = {
  confirmed: 'Confirmado',
  pending: 'Pendiente',
  inactive: 'De baja',
};

/** Porcentaje de países pintados sobre el atlas, redondeado (legacy `Math.round`). */
export function countriesPercent(painted: number, total: number): number {
  return total > 0 ? Math.round((painted / total) * 100) : 0;
}

/** Tarjeta de KPI del informe. */
export interface ReportKpi {
  readonly label: string;
  readonly value: string;
  readonly detail: string;
  readonly highlight: boolean;
}

/** Los cuatro KPIs de la cabecera (legacy L12050-12075); vacío sin plan. */
export function reportKpis(model: TripReportModel): readonly ReportKpi[] {
  const plan = model.plan;
  if (!plan) return [];
  const painted = plan.paintedCountries.length;
  const route = plan.route;
  const countries: ReportKpi = {
    label: 'Países y ruta',
    value: `${painted} países (${countriesPercent(painted, plan.totalCountries)} %)`,
    detail: `${route?.stops.length ?? 0} paradas • ${km(route?.distanceKm ?? 0)}`,
    highlight: false,
  };
  if (!route) return [countries];
  return [
    countries,
    {
      label: `Hospedaje (${route.nights} noches)`,
      value: amount(route.lodgingTotal),
      detail: `Prom. ${amount(route.avgLodgingPerNight)} / noche`,
      highlight: false,
    },
    {
      label: 'Comida y transporte',
      value: amount({
        amountMinor: route.foodTotal.amountMinor + route.transportTotal.amountMinor,
        currency: route.foodTotal.currency,
      }),
      detail: `Comida ${amount(route.foodTotal)} • Transporte ${amount(route.transportTotal)}`,
      highlight: false,
    },
    {
      label: 'Total estimado / persona',
      value: amount(route.totalPerPerson),
      detail: `${route.connectedLegs} tramos conectados`,
      highlight: true,
    },
  ];
}

/** Pie de la tabla del itinerario (legacy «TOTAL GENERAL POR PERSONA»). */
export function itineraryFooterLabel(legs: number, transport: Money): string {
  return `Total general por persona (${legs} tramos de transporte: ${amount(transport)})`;
}

/** Pie del documento: moneda y estilo de las tarifas. */
export function tariffsNote(model: TripReportModel): string {
  const plan = model.plan;
  const currency = plan?.currency ?? model.header.baseCurrency;
  return plan
    ? `Tarifas estimadas por persona en ${currency} (${plan.budgetTier})`
    : `Moneda del viaje: ${currency}`;
}

/** Título del documento (pestaña del navegador y `<title>` del archivo). */
export function documentTitle(model: TripReportModel): string {
  return `Traveler by Serbaros · Informe de viaje · ${model.header.title} (${model.generatedOn})`;
}
