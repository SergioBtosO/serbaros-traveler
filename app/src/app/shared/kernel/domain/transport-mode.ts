/**
 * Medios de transporte (RN-27, `TRANSPORT_MODES` l. 5454). Están en el kernel porque los usan las
 * paradas (Planning) y las preferencias de llegada y salida de integrantes y orígenes (Trip Management).
 */
export const TRANSPORT_MODES = ['plane', 'train', 'bus', 'car', 'moto', 'walk', 'ship'] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export const isTransportMode = (value: unknown): value is TransportMode =>
  typeof value === 'string' && (TRANSPORT_MODES as readonly string[]).includes(value);
