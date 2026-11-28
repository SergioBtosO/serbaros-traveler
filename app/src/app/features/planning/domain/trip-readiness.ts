import type { Money } from '@/shared/kernel/domain/money';

/** Lo que mira la preparación del viaje (RN-09). */
export interface ReadinessInput {
  /** Paradas de la ruta de agenda. */
  readonly stops: number;
  /** Estimado por persona de esa ruta. */
  readonly perPerson: Money;
  readonly confirmed: number;
}

/** Preparación 0/3 (legacy `renderTripSummaryPanel`, l. 7768–7772). Es solo indicativa (RN-09). */
export interface TripReadiness {
  /** Ruta e itinerario: al menos 2 paradas. */
  readonly route: boolean;
  /** Presupuesto estimado mayor que 0. */
  readonly budget: boolean;
  /** Al menos un integrante confirmado. */
  readonly members: boolean;
  /** Cuántos de los tres están listos. */
  readonly ready: number;
}

export function tripReadiness(input: ReadinessInput): TripReadiness {
  const route = input.stops >= 2;
  const budget = input.perPerson.amountMinor > 0;
  const members = input.confirmed > 0;
  return { route, budget, members, ready: [route, budget, members].filter(Boolean).length };
}
