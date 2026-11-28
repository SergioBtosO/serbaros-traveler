import { TRANSPORT_MODES, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import { TRANSPORT_LABELS } from '../domain/transport-labels';

export { TRANSPORT_LABELS };

/** Color de cada medio (legacy, l. 5454): las líneas «según transporte» y los iconos de tramo. */
export const TRANSPORT_COLORS: Readonly<Record<TransportMode, string>> = {
  plane: '#38bdf8',
  train: '#14b8a6',
  bus: '#f59e0b',
  car: '#84cc16',
  moto: '#f43f5e',
  walk: '#eab308',
  ship: '#06b6d4',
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
