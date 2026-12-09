import cases from '../../../../../../../docs/testing/casos-financieros-S00.json';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { StopId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, type Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { estimateBudget, type RateLookup } from '../../domain/budget-estimate';
import { goalProgress, groupTotal, type BudgetGoalTarget } from '../../domain/budget-goal';
import type { BudgetTier } from '../../domain/plan-settings';
import type { Stop } from '../../domain/stop';
import { StaticRateCatalog } from './static-rate-catalog';

const display = (value: Money): string =>
  formatAmount(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\b(\d)\.(\d{3})(?!\d|\.)/g, '$1$2');

/**
 * TV1-030: el presupuesto estimado cuadra con los casos aprobados de S00 (TV1-004,
 * docs/testing/casos-financieros-S00.json): PRE-01, PRE-02, PRE-03, PRE-04 y PER-01 (la parte del
 * presupuesto; la cifra de personas de PER-01 se prueba en trips, con HeadcountPolicy). Los importes esperados se leen
 * del propio JSON, así que el test no puede desalinearse de los casos.
 */

interface FixtureStop {
  readonly id: string;
  readonly name: string;
  readonly countryEs: string;
  readonly nights: number;
  readonly connectFromPrev?: boolean;
  readonly transportFromPrev?: string;
  readonly customLegCostEur?: number;
  readonly customLodgingCostEur?: number;
  readonly customFoodCostEur?: number;
}

interface Case {
  id: string;
  input: Record<string, unknown>;
  v1Expected: Record<string, unknown>;
}
const byId = (id: string) => (cases as { cases: Case[] }).cases.find((c) => c.id === id)!;

/** «673.00 EUR» → Money. */
function parse(value: string): Money {
  const [amount, currency] = value.split(' ');
  const parsed = moneyFromDecimal(Number(amount), currency as Currency);
  if (!parsed.ok) throw new Error(value);
  return parsed.value;
}

const eur = (amount: number): Money => parse(`${amount} EUR`);

function toStops(
  route: readonly FixtureStop[],
  custom: Partial<Record<string, Money>> = {},
): Stop[] {
  return route.map((s, i) => ({
    id: `00000000-0000-4000-8000-00000004000${i}` as StopId,
    place: {
      name: s.name,
      countryKey: null,
      countryNameEs: s.countryEs,
      countryNameEn: s.countryEs,
      point: { lat: 0, lon: i },
    },
    nights: s.nights,
    transportFromPrev: (s.transportFromPrev ?? 'plane') as Stop['transportFromPrev'],
    connectedFromPrev: s.connectFromPrev !== false,
    paint: { color: '#10b981', category: 'visited' },
    customRates: {
      ...(s.customLegCostEur !== undefined ? { leg: eur(s.customLegCostEur) } : {}),
      ...(s.customLodgingCostEur !== undefined ? { lodging: eur(s.customLodgingCostEur) } : {}),
      ...(s.customFoodCostEur !== undefined ? { food: eur(s.customFoodCostEur) } : {}),
      ...(custom[s.id] ? { lodging: custom[s.id] } : {}),
    },
  }));
}

function lookup(tier: BudgetTier): RateLookup {
  const catalog = new StaticRateCatalog();
  return {
    stop: (stop) => catalog.stopRates(stop.place, tier),
    leg: (from, to) => catalog.legRates(from.place, to.place, to.transportFromPrev, tier),
  };
}

describe('Presupuesto estimado frente a los casos de S00 (TV1-030)', () => {
  it('PRE-01: hospedaje, comida con el día extra (D-02, D-17), tramo personalizado y estilos', () => {
    const c = byId('PRE-01');
    const route = c.input['route'] as FixtureStop[];
    for (const tier of ['mid', 'comfort'] as const) {
      const expected = c.v1Expected[tier] as Record<string, string | number>;
      const budget = estimateBudget(toStops(route), 'EUR', lookup(tier));
      expect(budget.lodging).toEqual(parse(expected['lodging'] as string));
      expect(budget.food).toEqual(parse(expected['food'] as string));
      expect(budget.transport).toEqual(parse(expected['transport'] as string));
      expect(budget.perPerson).toEqual(parse(expected['perPerson'] as string));
      expect(display(budget.perPerson)).toBe(
        (c.v1Expected['display'] as Record<string, string>)[tier],
      );
    }
    const mid = estimateBudget(toStops(route), 'EUR', lookup('mid'));
    expect(mid.totalNights).toBe(5);
    expect(mid.days).toBe(6);
    // El tramo cortado (S2) no suma transporte (RN-29).
    expect(mid.legs).toBe(1);
  });

  it('PRE-02: tarifas escritas en COP, sin conversiones intermedias, y sus equivalentes', () => {
    const c = byId('PRE-02');
    const expected = c.v1Expected as Record<string, unknown>;
    const route = c.input['route'] as FixtureStop[];
    // Lo que escribe el usuario, del propio JSON (4c, second review de S04).
    const typed = c.input['userTyped'] as { lodgingPerNight: string; foodPerDay: string };
    const stops = toStops(route).map((s) => ({
      ...s,
      customRates: {
        lodging: parse(typed.lodgingPerNight),
        food: parse(typed.foodPerDay),
      },
    }));
    const budget = estimateBudget(stops, 'COP', lookup('mid'));
    expect(budget.lodging).toEqual(parse(expected['lodging'] as string));
    expect(budget.food).toEqual(parse(expected['food'] as string));
    expect(budget.perPerson).toEqual(parse(expected['perPerson'] as string));
    const displayExpected = expected['display'] as Record<string, string>;
    expect(display(budget.perPerson)).toBe(displayExpected['perPerson']);

    const equivalents = expected['equivalents'] as Record<string, string>;
    for (const currency of ['EUR', 'USD'] as const) {
      const converted = estimateBudget(stops, currency, lookup('mid'));
      expect(converted.perPerson).toEqual(parse(`${equivalents[currency]} ${currency}`));
      expect(display(converted.perPerson)).toBe(displayExpected[currency]);
    }
  });

  it('PRE-04: el día extra con la tarifa de la última parada, también con 0 noches', () => {
    const c = byId('PRE-04');
    const expected = c.v1Expected as Record<string, Record<string, string | number>>;
    for (const variant of ['a', 'b', 'c'] as const) {
      const route = (c.input[variant] as { route: FixtureStop[] }).route;
      const budget = estimateBudget(toStops(route), 'EUR', lookup('mid'));
      expect(budget.days).toBe(expected[variant]['days']);
      expect(budget.food).toEqual(parse(expected[variant]['food'] as string));
      expect(budget.perPerson).toEqual(parse(expected[variant]['perPerson'] as string));
      expect(display(budget.perPerson)).toBe(expected[variant]['display']);
    }
  });

  it('PRE-03: meta de grupo con las personas de HeadcountPolicy y meta por persona (D-01)', () => {
    const c = byId('PRE-03');
    const expected = c.v1Expected as Record<string, Record<string, string | number>>;
    const displayExpected = expected['display'] as Record<string, string>;
    const route = byId('PRE-01').input['route'] as FixtureStop[];
    const perPerson = estimateBudget(toStops(route), 'EUR', lookup('mid')).perPerson;
    expect(perPerson).toEqual(parse(expected['person']['actual'] as string));

    const goal = (key: string): BudgetGoalTarget => {
      const g = c.input[key] as { scope: 'person' | 'group'; amount: number; currency: Currency };
      return { scope: g.scope, amount: parse(`${g.amount} ${g.currency}`) };
    };
    const headcount = expected['group']['headcount'] as number;
    // Tres confirmados de cuatro registrados: la meta usa 3, no el máximo (6).
    const travelers = c.input['travelers'] as { status: string }[];
    expect(travelers.filter((t) => t.status === 'confirmed')).toHaveLength(headcount);

    const group = goalProgress(goal('goalGroup'), perPerson, headcount);
    expect(group.actual).toEqual(parse(expected['group']['actual'] as string));
    expect(group.target).toEqual(parse(expected['group']['target'] as string));
    expect(group.percent).toBe(expected['group']['pct']);
    expect(group.remaining).toEqual(parse(expected['group']['available'] as string));
    expect(`${display(group.actual)} / ${display(group.target)} (${group.percent} %)`).toBe(
      displayExpected['groupValues'],
    );
    expect(group.level).toBe('within');

    const person = goalProgress(goal('goalPerson'), perPerson, headcount);
    expect(person.percent).toBe(expected['person']['pct']);
    expect(person.remaining).toEqual({
      ...parse(expected['person']['exceeds'] as string),
      amountMinor: -parse(expected['person']['exceeds'] as string).amountMinor,
    });
    expect(`${display(person.actual)} / ${display(person.target)} (${person.percent} %)`).toBe(
      displayExpected['personValues'],
    );
    expect(person.level).toBe('over');

    expect(display(groupTotal(perPerson, headcount))).toBe(displayExpected['groupTotalCard']);
  });

  it('PER-01: el estimado del grupo es el de persona por las personas efectivas', () => {
    const c = byId('PER-01');
    const expected = c.v1Expected as Record<string, Record<string, string | number>>;
    const perPerson = estimateBudget(
      toStops(c.input['route'] as FixtureStop[]),
      'EUR',
      lookup('mid'),
    ).perPerson;
    expect(perPerson).toEqual(eur(c.input['perPersonEstimateEur'] as number));
    for (const scenario of ['a', 'b', 'c'] as const) {
      const headcount = expected[scenario]['headcount'] as number;
      expect(expected[scenario]['groupGoal']).toBe(headcount);
      expect(groupTotal(perPerson, headcount)).toEqual(
        parse(expected[scenario]['groupEstimate'] as string),
      );
      const goal = goalProgress({ scope: 'group', amount: eur(1000) }, perPerson, headcount);
      expect(goal.actual).toEqual(parse(expected[scenario]['groupGoalActual'] as string));
    }
  });

  it('sin paradas, todo a cero y sin días', () => {
    const budget = estimateBudget([], 'EUR', lookup('mid'));
    expect(budget).toMatchObject({ days: 0, totalNights: 0, legs: 0 });
    expect(budget.perPerson.amountMinor).toBe(0);
  });
});

describe('StaticRateCatalog (RN-33, RN-35)', () => {
  const place = (name: string, country: string, lat = 0, lon = 0) => ({
    name,
    countryKey: null,
    countryNameEs: country,
    countryNameEn: country,
    point: { lat, lon },
  });
  const catalog = new StaticRateCatalog();

  it('ciudad, luego país sin tildes, luego el valor por defecto', () => {
    expect(catalog.stopRates(place('Madrid', 'España'), 'mid').lodging).toEqual(eur(85));
    expect(catalog.stopRates(place('Sevilla', 'España'), 'mid').lodging).toEqual(eur(75));
    expect(catalog.stopRates(place('Lugar', 'Atlántida'), 'budget').food).toEqual(eur(19));
    expect(catalog.stopRates(place('Madrid', 'España'), 'mid').note).toContain('Centro');
  });

  it('tramos conocidos y fórmula por km, con el multiplicador del estilo', () => {
    const madrid = place('Madrid', 'España', 40.42, -3.7);
    const toledo = place('Toledo', 'España', 39.86, -4.02);
    expect(catalog.legRates(madrid, toledo, 'car', 'mid').cost).toEqual(eur(16));
    expect(catalog.legRates(madrid, toledo, 'car', 'comfort').cost).toEqual(eur(23));
    const walk = catalog.legRates(madrid, toledo, 'walk', 'mid');
    expect(walk.cost).toEqual(eur(0));
    expect(walk.km).toBeGreaterThan(60);
    const train = catalog.legRates(madrid, toledo, 'train', 'budget');
    // max(15, 12 + km × 0,085) × 0,78, redondeado a euros.
    expect(train.cost).toEqual(eur(Math.round(Math.max(15, 12 + train.km * 0.085) * 0.78)));
  });
});
