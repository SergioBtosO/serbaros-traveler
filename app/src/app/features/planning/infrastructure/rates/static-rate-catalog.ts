import { Injectable } from '@angular/core';
import { haversineKm } from '@/shared/kernel/domain/geo-point';
import type { Money } from '@/shared/kernel/domain/money';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { TravelRateCatalog } from '../../application/travel-rate-catalog';
import type { LegRates, StopRates } from '../../domain/budget-estimate';
import type { BudgetTier } from '../../domain/plan-settings';
import type { Place } from '../../domain/stop';
import {
  CITY_NIGHTLY_EUR,
  COUNTRY_NIGHTLY_EUR,
  RATE_TABLES_VERSION,
  SPECIFIC_LEGS_EUR,
} from './legacy-rate-tables';

/** Multiplicador del estilo sobre el transporte estimado (RN-35, legacy l. 5875). */
const TIER_MULTIPLIER: Readonly<Record<BudgetTier, number>> = {
  budget: 0.78,
  mid: 1,
  comfort: 1.45,
};

const eur = (amount: number): Money => ({ amountMinor: Math.round(amount * 100), currency: 'EUR' });
const km = (value: number) => value.toLocaleString('es-ES');

/** Coste base en EUR por medio y distancia (legacy `getEstimatedTransportLegInfoEur`, l. 5890). */
function formula(mode: TransportMode, distance: number): { base: number; description: string } {
  switch (mode) {
    case 'plane':
      if (distance > 4000)
        return {
          base: 420 + distance * 0.032,
          description: `Vuelo intercontinental (${km(distance)} km)`,
        };
      if (distance > 1200)
        return {
          base: 55 + distance * 0.045,
          description: `Vuelo medio alcance (${km(distance)} km)`,
        };
      return {
        base: 42 + distance * 0.055,
        description: `Vuelo regional / europeo (${km(distance)} km)`,
      };
    case 'train':
      return {
        base: Math.max(15, 12 + distance * 0.085),
        description: `Boleto de tren interurbano (${km(distance)} km)`,
      };
    case 'bus':
      return {
        base: Math.max(9, 7 + distance * 0.045),
        description: `Boleto de bus de línea (${km(distance)} km)`,
      };
    case 'car':
      return {
        base: Math.max(10, 6 + distance * 0.13),
        description: `Automóvil: combustible + peajes/viñeta (${km(distance)} km)`,
      };
    case 'moto':
      return {
        base: Math.max(7, 4 + distance * 0.075),
        description: `Moto: combustible + peajes (${km(distance)} km)`,
      };
    case 'ship':
      return {
        base: Math.max(25, 22 + distance * 0.12),
        description: `Ferry / Barco pasajero (${km(distance)} km)`,
      };
    default:
      return { base: 0, description: `Tramo caminando (${km(distance)} km)` };
  }
}

/**
 * Adaptador de `TravelRateCatalog` con las tablas del legacy (RN-33, RN-35): ciudad → país → valor
 * por defecto, y tramos conocidos o fórmula por distancia × estilo. Como el legacy, el transporte
 * estimado se redondea a euros enteros (paridad).
 */
@Injectable()
export class StaticRateCatalog extends TravelRateCatalog {
  readonly version = RATE_TABLES_VERSION;

  stopRates(place: Place, tier: BudgetTier): StopRates {
    const city = CITY_NIGHTLY_EUR[normalizeForComparison(place.name)];
    const country =
      COUNTRY_NIGHTLY_EUR[normalizeForComparison(place.countryNameEs)] ??
      COUNTRY_NIGHTLY_EUR[normalizeForComparison(place.countryNameEn)];
    const table = city ?? country ?? COUNTRY_NIGHTLY_EUR['default'];
    return {
      lodging: eur(table.lodging[tier]),
      food: eur(table.food[tier]),
      note: city?.note ?? null,
    };
  }

  legRates(from: Place, to: Place, mode: TransportMode, tier: BudgetTier): LegRates {
    const distance = Math.round(haversineKm(from.point, to.point));
    const multiplier = TIER_MULTIPLIER[tier];
    const known =
      SPECIFIC_LEGS_EUR[
        `${normalizeForComparison(from.name)}->${normalizeForComparison(to.name)}|${mode}`
      ];
    if (known) {
      return {
        cost: eur(Math.round(known.cost * multiplier)),
        km: distance,
        description: known.desc,
      };
    }
    const { base, description } = formula(mode, distance);
    return { cost: eur(Math.round(base * multiplier)), km: distance, description };
  }
}
