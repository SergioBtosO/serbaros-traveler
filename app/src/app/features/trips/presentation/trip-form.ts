import { CURRENCIES, type Currency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { moneyFromDecimal, toDecimal } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { parseLocalDate, type LocalDate } from '@/shared/kernel/domain/time';
import type {
  BudgetGoalScope,
  TripDefinition,
  TripDefinitionInput,
} from '../domain/trip-definition';

/** Valores del formulario M02 tal como los escribe el Viajero (texto y números sin validar). */
export interface TripFormValue {
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly baseCurrency: Currency;
  readonly budgetScope: BudgetGoalScope;
  /** Importe escrito, en unidades mayores (`3000.00`). Vacío = sin meta. */
  readonly budgetAmount: string;
  readonly budgetCurrency: Currency;
}

/** Etiquetas de moneda de M02 (legacy l. 4150-4154 y 4225-4229). */
export const CURRENCY_LABELS: Readonly<Record<Currency, string>> = {
  EUR: 'EUR · Euro',
  USD: 'USD · Dólar estadounidense',
  COP: 'COP · Peso colombiano',
};
export const CURRENCY_OPTIONS = CURRENCIES;

const addDays = (date: LocalDate, days: number): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const probe = new Date(Date.UTC(y, m - 1, d + days));
  return probe.toISOString().slice(0, 10);
};

/** Valores por defecto de «Define tu viaje»: inicio en 14 días, regreso en 21, de 2 a 8 personas. */
export function emptyTripForm(today: LocalDate): TripFormValue {
  return {
    title: '',
    startDate: addDays(today, 14),
    endDate: addDays(today, 21),
    membersMin: 2,
    membersMax: 8,
    baseCurrency: 'EUR',
    budgetScope: 'person',
    budgetAmount: '',
    budgetCurrency: 'EUR',
  };
}

/** Valores de «Editar tu viaje» a partir de la definición guardada. */
export function tripFormFrom(definition: TripDefinition): TripFormValue {
  const goal = definition.budgetGoal;
  return {
    title: definition.title,
    startDate: definition.dates.start ?? '',
    endDate: definition.dates.end ?? '',
    membersMin: definition.membersMin,
    membersMax: definition.membersMax,
    baseCurrency: definition.baseCurrency,
    budgetScope: goal?.scope ?? 'person',
    budgetAmount: goal ? String(toDecimal(goal.amount)) : '',
    budgetCurrency: goal?.amount.currency ?? definition.baseCurrency,
  };
}

/**
 * Pasos −/+ de integrantes, como `btn-member-step` del legacy: el mínimo nunca baja de 1 y arrastra
 * al máximo; el máximo nunca baja del mínimo.
 */
export function stepMembers(value: TripFormValue, target: 'min' | 'max', delta: number) {
  if (target === 'min') {
    const membersMin = Math.max(1, value.membersMin + delta);
    return { membersMin, membersMax: Math.max(value.membersMax, membersMin) };
  }
  return {
    membersMin: value.membersMin,
    membersMax: Math.max(value.membersMin, value.membersMax + delta),
  };
}

/**
 * Convierte el formulario en la entrada del dominio. Solo traduce formatos (fechas, importe a Money):
 * las reglas (RN-01 a RN-06) las valida `createTripDefinition`. Un importe vacío o 0 es «sin meta».
 */
export function toDefinitionInput(
  value: TripFormValue,
  keep: Pick<TripDefinitionInput, 'cover'> = {},
): Result<TripDefinitionInput, DomainError> {
  const amountText = value.budgetAmount.trim().replace(',', '.');
  let budgetGoal: TripDefinitionInput['budgetGoal'] = null;
  if (amountText) {
    const amount = moneyFromDecimal(Number(amountText), value.budgetCurrency);
    if (!amount.ok) return err(amount.error);
    budgetGoal = { scope: value.budgetScope, amount: amount.value };
  }
  return ok({
    title: value.title,
    startDate: parseLocalDate(value.startDate),
    endDate: parseLocalDate(value.endDate),
    membersMin: Math.trunc(value.membersMin),
    membersMax: Math.trunc(value.membersMax),
    baseCurrency: value.baseCurrency,
    budgetGoal,
    cover: keep.cover ?? null,
  });
}
