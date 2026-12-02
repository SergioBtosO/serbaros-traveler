import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { DisplayCurrency } from '../domain/dashboard-summary';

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

/**
 * Importe compacto de las tarjetas de viaje (D-50): sin decimales («290 €», «1080 US$»,
 * «4.650.000 COP»). La conversión desde EUR usa la tabla `legacy-2026-11` solo para presentar.
 */
export function formatTripAmount(eurCents: number, currency: DisplayCurrency): string {
  return formatAmount(convertMoney({ amountMinor: eurCents, currency: 'EUR' }, currency), {
    compact: true,
  });
}

/** Integrantes de la tarjeta: «3 / 8 integrantes» o «Sin integrantes (2–8)». */
export function membersLabel(travelers: number, min: number, max: number): string {
  return travelers > 0 ? `${travelers} / ${max} integrantes` : `Sin integrantes (${min}–${max})`;
}
