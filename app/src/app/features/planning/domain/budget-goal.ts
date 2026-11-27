import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import type { Money } from '@/shared/kernel/domain/money';

/** De dónde sale la cifra de personas (HeadcountPolicy de trips, D-01). */
export type HeadcountBasis = 'confirmed' | 'registered' | 'minimum';

/** Personas efectivas del viaje, con su origen, para rotular «Total grupo (3 confirmados)». */
export interface BudgetHeadcount {
  readonly count: number;
  readonly basis: HeadcountBasis;
}

/** Meta de presupuesto del viaje (RN-06), en la moneda en que se guardó. */
export interface BudgetGoalTarget {
  readonly scope: 'person' | 'group';
  readonly amount: Money;
}

/** Color de la barra de la meta (legacy l. 8370): hasta 85 %, hasta 100 % y por encima. */
export type GoalLevel = 'within' | 'near' | 'over';

/** Avance del presupuesto estimado frente a la meta (legacy `trip-budget-target-*`, l. 8352-8381). */
export interface GoalProgress {
  readonly scope: 'person' | 'group';
  /** Personas de la meta de grupo: las de HeadcountPolicy, no el máximo del viaje (D-01, PRE-03). */
  readonly headcount: number;
  readonly actual: Money;
  /** La meta en la moneda del presupuesto (una conversión half-even con la tabla, ADR-018). */
  readonly target: Money;
  /** `round(actual / target × 100)`; 0 si la meta es 0. */
  readonly percent: number;
  /** `target − actual`: positivo, disponible; negativo, exceso. */
  readonly remaining: Money;
  readonly level: GoalLevel;
}

/** Total del grupo: el estimado por persona por las personas efectivas (D-01, PER-01). */
export const groupTotal = (perPerson: Money, headcount: number): Money => ({
  amountMinor: perPerson.amountMinor * headcount,
  currency: perPerson.currency,
});

/**
 * Compara el estimado por persona (o del grupo, por las personas efectivas) con la meta, en la
 * moneda del estimado (RN-06, D-01, PRE-03).
 */
export function goalProgress(
  goal: BudgetGoalTarget,
  perPerson: Money,
  headcount: number,
): GoalProgress {
  const actual = goal.scope === 'group' ? groupTotal(perPerson, headcount) : perPerson;
  const target = convertMoney(goal.amount, perPerson.currency);
  const percent =
    target.amountMinor > 0 ? Math.round((actual.amountMinor * 100) / target.amountMinor) : 0;
  return {
    scope: goal.scope,
    headcount,
    actual,
    target,
    percent,
    remaining: {
      amountMinor: target.amountMinor - actual.amountMinor,
      currency: perPerson.currency,
    },
    level: percent > 100 ? 'over' : percent > 85 ? 'near' : 'within',
  };
}
