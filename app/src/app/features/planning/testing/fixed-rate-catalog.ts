import type { Money } from '@/shared/kernel/domain/money';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { TravelRateCatalog } from '../application/travel-rate-catalog';
import type { LegRates, StopRates } from '../domain/budget-estimate';
import type { BudgetTier } from '../domain/plan-settings';
import type { Place } from '../domain/stop';

const eur = (amount: number): Money => ({ amountMinor: amount * 100, currency: 'EUR' });

/**
 * Doble de TravelRateCatalog: 100 €/noche (200 en Confort) y 30 €/día; cada tramo cuesta 50 € en
 * Estándar y el doble en Confort. Con `samplePlan` (Tokio 0 n → Kioto 2 n → Seúl 2 n): 650 € por
 * persona en Estándar.
 */
export class FixedRateCatalog extends TravelRateCatalog {
  readonly version = 'prueba-1';
  stopRates(_place: Place, tier: BudgetTier): StopRates {
    return { lodging: eur(tier === 'comfort' ? 200 : 100), food: eur(30), note: null };
  }
  legRates(_from: Place, _to: Place, _mode: TransportMode, tier: BudgetTier): LegRates {
    return { cost: eur(tier === 'comfort' ? 100 : 50), km: 400, description: 'Tramo' };
  }
}
