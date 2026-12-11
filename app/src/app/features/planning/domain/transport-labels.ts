import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/** Nombre de cada medio (legacy `TRANSPORT_MODES`, l. 5454). Lo usan la UI y la bitácora. */
export const TRANSPORT_LABELS: Readonly<Record<TransportMode, string>> = {
  plane: 'Avión',
  train: 'Tren',
  bus: 'Bus',
  car: 'Automóvil',
  moto: 'Moto',
  walk: 'Caminando',
  ship: 'Barco',
};
