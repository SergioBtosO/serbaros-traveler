import type { Currency } from '@/shared/kernel/domain/currency';
import { dateRange, type DateRange } from '@/shared/kernel/domain/date-range';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import { isNegativeMoney, isZeroMoney, type Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { LocalDate } from '@/shared/kernel/domain/time';

/** Tope de integrantes y de `membersMax` (RN-03: inputs con `max=99`). */
export const MEMBERS_LIMIT = 99;

/** Alcance de la meta de presupuesto (RN-06). */
export type BudgetGoalScope = 'person' | 'group';

/** Meta de presupuesto opcional (RN-06), con su moneda. Si está en la moneda base y esta cambia, se convierte (D-33). */
export interface BudgetGoal {
  readonly scope: BudgetGoalScope;
  readonly amount: Money;
}

/** Definición del viaje (domain-model §4.1). */
export interface TripDefinition {
  /** Obligatorio, sin espacios sobrantes (RN-01). El legacy no fija longitud máxima. */
  readonly title: string;
  /** RN-02 y RN-08: extremos opcionales mientras sean «Fechas por definir». */
  readonly dates: DateRange;
  /** 1 ≤ `membersMin` ≤ `membersMax` ≤ 99 (RN-03). */
  readonly membersMin: number;
  readonly membersMax: number;
  /** Se puede cambiar siempre, con recálculo y aviso (D-25). */
  readonly baseCurrency: Currency;
  readonly budgetGoal: BudgetGoal | null;
  /** Portada comprimida en el almacén de adjuntos (RN-07, ADR-017). */
  readonly cover: FileRef | null;
}

export interface TripDefinitionInput {
  readonly title: string;
  readonly startDate: LocalDate | null;
  readonly endDate: LocalDate | null;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly baseCurrency: Currency;
  /** Una meta de importe 0 equivale a no tener meta (valor por defecto del legacy). */
  readonly budgetGoal?: BudgetGoal | null;
  readonly cover?: FileRef | null;
}

const isCount = (value: number): boolean => Number.isSafeInteger(value) && value >= 1;

/** Valida la definición: RN-01, RN-02, RN-03 y RN-06. */
export function createTripDefinition(
  input: TripDefinitionInput,
): Result<TripDefinition, DomainError> {
  const title = cleanText(input.title);
  if (!title) return err(domainError('TRIP_TITLE_REQUIRED', 'El título del viaje es obligatorio'));

  const dates = dateRange(input.startDate, input.endDate);
  if (!dates.ok) {
    return err(
      domainError(
        'TRIP_END_BEFORE_START',
        'La fecha de regreso no puede ser anterior a la de inicio',
      ),
    );
  }

  if (!isCount(input.membersMin)) {
    return err(domainError('TRIP_MEMBERS_MIN_INVALID', 'El mínimo de integrantes debe ser ≥ 1'));
  }
  if (!Number.isSafeInteger(input.membersMax) || input.membersMax < input.membersMin) {
    return err(
      domainError(
        'TRIP_MEMBERS_MAX_BELOW_MIN',
        'El máximo de integrantes no puede ser menor que el mínimo',
      ),
    );
  }
  if (input.membersMax > MEMBERS_LIMIT) {
    return err(
      domainError('TRIP_MEMBERS_MAX_TOO_HIGH', `El máximo de integrantes es ${MEMBERS_LIMIT}`),
    );
  }

  const goal = input.budgetGoal ?? null;
  if (goal && isNegativeMoney(goal.amount)) {
    return err(
      domainError('TRIP_BUDGET_GOAL_NEGATIVE', 'La meta de presupuesto no puede ser negativa'),
    );
  }

  return ok({
    title,
    dates: dates.value,
    membersMin: input.membersMin,
    membersMax: input.membersMax,
    baseCurrency: input.baseCurrency,
    budgetGoal: goal && !isZeroMoney(goal.amount) ? goal : null,
    cover: input.cover ?? null,
  });
}

/** Vuelve a la forma de entrada, para editar solo algunos campos. */
export function toDefinitionInput(definition: TripDefinition): TripDefinitionInput {
  return {
    title: definition.title,
    startDate: definition.dates.start,
    endDate: definition.dates.end,
    membersMin: definition.membersMin,
    membersMax: definition.membersMax,
    baseCurrency: definition.baseCurrency,
    budgetGoal: definition.budgetGoal,
    cover: definition.cover,
  };
}
