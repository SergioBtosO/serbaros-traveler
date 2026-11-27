import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { BudgetTier } from '../domain/plan-settings';
import type { LegRates, StopRates } from '../domain/budget-estimate';
import type { Place } from '../domain/stop';

/**
 * Puerto de salida (hexagonal-architecture §4, RN-33/RN-35): tarifas orientativas por ciudad, país y
 * tramo, según el estilo del presupuesto. Adaptador V1: `StaticRateCatalog`, con las tablas del legacy
 * versionadas (`legacy-2026-11`). Las tarifas se dan en EUR, como en el legacy.
 */
export abstract class TravelRateCatalog {
  abstract readonly version: string;
  abstract stopRates(place: Place, tier: BudgetTier): StopRates;
  abstract legRates(from: Place, to: Place, mode: TransportMode, tier: BudgetTier): LegRates;
}
