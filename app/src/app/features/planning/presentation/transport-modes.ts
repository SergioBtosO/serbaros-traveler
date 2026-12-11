import { TRANSPORT_MODES, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import { TRANSPORT_LABELS } from '../domain/transport-labels';

export { TRANSPORT_LABELS };

/**
 * Color de cada medio: las líneas «según transporte» del mapa y la línea de tiempo de Rutas. Tonos bien
 * separados entre sí y de los pines (inicio azul, escala verde, fin violeta); el legacy (l. 5454) usaba
 * celeste, verde azulado y cian, que se confundían.
 */
export const TRANSPORT_COLORS: Readonly<Record<TransportMode, string>> = {
  plane: '#38bdf8', // celeste
  train: '#f97316', // naranja
  bus: '#facc15', // amarillo
  car: '#ec4899', // rosa
  moto: '#a3e635', // lima
  walk: '#2dd4bf', // turquesa
  ship: '#6366f1', // índigo
};

/** Icono de lucide de cada medio (el legacy usaba Font Awesome). */
export const TRANSPORT_ICONS: Readonly<Record<TransportMode, string>> = {
  plane: 'lucidePlane',
  train: 'lucideTrainFront',
  bus: 'lucideBus',
  car: 'lucideCar',
  moto: 'lucideBike',
  walk: 'lucideFootprints',
  ship: 'lucideShip',
};

export const TRANSPORT_OPTIONS = TRANSPORT_MODES.map((mode) => ({
  mode,
  label: TRANSPORT_LABELS[mode],
  icon: TRANSPORT_ICONS[mode],
}));

/**
 * Tiempo estimado de un tramo: velocidad media puerta a puerta y, en avión y barco, un margen fijo de
 * embarque. Es una orientación para la pantalla («~2h 52m»), no un dato de reserva.
 */
const SPEED_KMH: Readonly<Record<TransportMode, number>> = {
  plane: 800,
  train: 145,
  bus: 70,
  car: 80,
  moto: 70,
  walk: 5,
  ship: 30,
};
const OVERHEAD_MIN: Readonly<Partial<Record<TransportMode, number>>> = { plane: 90, ship: 30 };

export function estimateLegMinutes(mode: TransportMode, km: number): number {
  return Math.round((km / SPEED_KMH[mode]) * 60 + (OVERHEAD_MIN[mode] ?? 0));
}

/** «~35m», «~2h 52m», «~1d 4h». */
export function formatLegDuration(minutes: number): string {
  if (minutes < 60) return `~${Math.max(1, minutes)}m`;
  const h = Math.floor(minutes / 60);
  if (h >= 24) return `~${Math.floor(h / 24)}d ${h % 24}h`;
  const m = minutes % 60;
  return m ? `~${h}h ${m}m` : `~${h}h`;
}
