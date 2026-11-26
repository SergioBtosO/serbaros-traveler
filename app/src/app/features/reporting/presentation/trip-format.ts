import type { LocalDate } from '@/shared/kernel/domain/time';
import { eurCentsIn, type DisplayCurrency } from '../domain/dashboard-summary';

/** `2026-12-09` → `09/12/2026` (`formatShortDateEs` del legacy). */
export function formatShortDate(date: LocalDate): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Fechas de la tarjeta: «09/12/2026 – 16/12/2026» o «Fechas por definir» (RN-08). */
export function tripDateLabel(start: LocalDate | null, end: LocalDate | null): string {
  return start && end
    ? `${formatShortDate(start)} – ${formatShortDate(end)}`
    : 'Fechas por definir';
}

const SYMBOLS: Readonly<Record<DisplayCurrency, string>> = { EUR: '€', USD: '$', COP: '$' };

/**
 * Importe en la moneda del viaje, como `formatEurWithCurrency` del legacy: sin decimales, `€1234`,
 * `$1234` y `$4.650.000 COP`. La conversión usa la tabla legacy-2026-11 (solo presentación, m5).
 */
export function formatTripAmount(eurCents: number, currency: DisplayCurrency): string {
  const value = Math.round(eurCentsIn(eurCents, currency));
  if (currency === 'COP') return `$${value.toLocaleString('es-CO')} COP`;
  return `${SYMBOLS[currency]}${value.toLocaleString('es-ES')}`;
}

/** Integrantes de la tarjeta: «3 / 8 integrantes» o «Sin integrantes (2–8)». */
export function membersLabel(travelers: number, min: number, max: number): string {
  return travelers > 0 ? `${travelers} / ${max} integrantes` : `Sin integrantes (${min}–${max})`;
}
