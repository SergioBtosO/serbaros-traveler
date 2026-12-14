import type { Currency } from '@/shared/kernel/domain/currency';
import { convertMoney, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { StopId } from '@/shared/kernel/domain/ids';
import { roundHalfEven, zeroMoney, type Money } from '@/shared/kernel/domain/money';
import { isFreeStay, type Stop } from './stop';

/** Tarifas de una parada por persona (RN-33): hospedaje por noche y comida por día. */
export interface StopRates {
  readonly lodging: Money;
  readonly food: Money;
  /** Nota de la tabla (legacy `getCityNightNote`), o `null`. */
  readonly note: string | null;
}

/** Coste por persona de un tramo (RN-35) y su descripción. */
export interface LegRates {
  readonly cost: Money;
  readonly km: number;
  readonly description: string;
}

/** Tarifas de las tablas, que el caso de uso pide al catálogo (`TravelRateCatalog`). */
export interface RateLookup {
  stop(stop: Stop): StopRates;
  leg(from: Stop, to: Stop): LegRates;
}

/** Desglose de una parada, en la moneda del presupuesto salvo las tarifas, que van en la suya. */
export interface StopBudget {
  readonly stopId: StopId;
  readonly nights: number;
  /** Días de comida: las noches, más el día extra en la última parada (D-02, D-17). */
  readonly foodDays: number;
  /** Tarifas que se aplican: la personalizada (en la moneda en que se escribió) o la de las tablas. */
  readonly lodgingRate: Money;
  readonly foodRate: Money;
  readonly customLodging: boolean;
  readonly customFood: boolean;
  /** Hospedaje gratuito (tarifa personalizada de 0, `isFreeStay`). */
  readonly freeStay: boolean;
  readonly note: string | null;
  readonly lodging: Money;
  readonly food: Money;
  /** Tramo que llega a la parada; `null` en el destino. */
  readonly leg: {
    readonly connected: boolean;
    readonly rate: Money;
    readonly custom: boolean;
    readonly km: number;
    readonly description: string;
    readonly cost: Money;
  } | null;
  /** Hospedaje + comida + tramo de llegada, en la moneda del presupuesto. */
  readonly subtotal: Money;
}

/** Presupuesto estimado por persona de una ruta (legacy `calculateFullBudgetSummary`). */
export interface BudgetEstimate {
  readonly currency: Currency;
  readonly totalNights: number;
  /** Noches en paradas con hospedaje gratuito; el resto son de pago. */
  readonly freeNights: number;
  /** Días de comida (D-02): noches + 1, o 0 si la ruta no tiene paradas. */
  readonly days: number;
  readonly lodging: Money;
  readonly food: Money;
  readonly transport: Money;
  readonly perPerson: Money;
  /** Tramos conectados que suman transporte (RN-29). */
  readonly legs: number;
  readonly avgLodgingPerNight: Money;
  readonly avgFoodPerDay: Money;
  readonly stops: readonly StopBudget[];
}

const times = (rate: Money, quantity: number): Money => ({
  amountMinor: rate.amountMinor * quantity,
  currency: rate.currency,
});

const sum = (values: readonly Money[], currency: Currency): Money => ({
  amountMinor: values.reduce((total, v) => total + v.amountMinor, 0),
  currency,
});

const average = (total: Money, count: number): Money =>
  count > 0
    ? { amountMinor: roundHalfEven(total.amountMinor / count), currency: total.currency }
    : zeroMoney(total.currency);

/**
 * Presupuesto estimado por persona (RN-33 a RN-35, D-02, D-13, D-17), en la moneda del presupuesto:
 * - hospedaje: noches × tarifa de la parada;
 * - comida: noches × tarifa, más un día extra con la tarifa de la última parada, aunque tenga 0
 *   noches (un viaje de 0 noches cuenta 1 día);
 * - transporte: los tramos conectados (RN-29), con su tarifa personalizada o la estimada.
 * Las tarifas personalizadas se guardan en la moneda en que se escriben; cada importe (tarifa ×
 * cantidad) se convierte una sola vez con half-even (R2) y luego se suma.
 */
export function estimateBudget(
  stops: readonly Stop[],
  currency: Currency,
  rates: RateLookup,
  table?: ExchangeRateTable,
): BudgetEstimate {
  const convert = (value: Money) => convertMoney(value, currency, table);
  const last = stops.length - 1;
  const breakdown: StopBudget[] = stops.map((stop, index) => {
    const tabled = rates.stop(stop);
    const lodgingRate = stop.customRates.lodging ?? tabled.lodging;
    const foodRate = stop.customRates.food ?? tabled.food;
    const foodDays = stop.nights + (index === last ? 1 : 0);
    let leg: StopBudget['leg'] = null;
    if (index > 0) {
      const estimated = rates.leg(stops[index - 1], stop);
      const rate = stop.customRates.leg ?? estimated.cost;
      leg = {
        connected: stop.connectedFromPrev,
        rate,
        custom: stop.customRates.leg !== undefined,
        km: estimated.km,
        description: estimated.description,
        cost: stop.connectedFromPrev ? convert(rate) : zeroMoney(currency),
      };
    }
    const lodging = convert(times(lodgingRate, stop.nights));
    const food = convert(times(foodRate, foodDays));
    return {
      stopId: stop.id,
      nights: stop.nights,
      foodDays,
      lodgingRate,
      foodRate,
      customLodging: stop.customRates.lodging !== undefined,
      customFood: stop.customRates.food !== undefined,
      freeStay: isFreeStay(stop),
      note: tabled.note,
      lodging,
      food,
      leg,
      subtotal: sum([lodging, food, ...(leg ? [leg.cost] : [])], currency),
    };
  });

  const totalNights = stops.reduce((total, s) => total + s.nights, 0);
  const days = stops.length ? totalNights + 1 : 0;
  const lodging = sum(
    breakdown.map((b) => b.lodging),
    currency,
  );
  const food = sum(
    breakdown.map((b) => b.food),
    currency,
  );
  const transport = sum(
    breakdown.flatMap((b) => (b.leg ? [b.leg.cost] : [])),
    currency,
  );
  return {
    currency,
    totalNights,
    freeNights: stops.reduce((total, s) => total + (isFreeStay(s) ? s.nights : 0), 0),
    days,
    lodging,
    food,
    transport,
    perPerson: sum([lodging, food, transport], currency),
    legs: breakdown.filter((b) => b.leg?.connected).length,
    avgLodgingPerNight: average(lodging, totalNights),
    avgFoodPerDay: average(food, days),
    stops: breakdown,
  };
}
