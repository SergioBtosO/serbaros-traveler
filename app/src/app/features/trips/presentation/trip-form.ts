import { CURRENCIES, CURRENCY_META, type Currency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { moneyFromDecimal, toDecimal } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import { parseLocalDate, type LocalDate } from '@/shared/kernel/domain/time';
import {
  MEMBERS_LIMIT,
  type BudgetGoalScope,
  type TripDefinition,
  type TripDefinitionInput,
} from '../domain/trip-definition';

/** Valores del formulario M02 tal como los escribe el Viajero (texto y números sin validar). */
export interface TripFormValue {
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly datesPending: boolean;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly baseCurrency: Currency;
  readonly budgetScope: BudgetGoalScope;
  /** Importe escrito, en unidades mayores (`1500`). Obligatorio y > 0 en el formulario. */
  readonly budgetAmount: string;
  readonly budgetCurrency: Currency;
}

export type TripFormField =
  'title' | 'startDate' | 'endDate' | 'membersMin' | 'membersMax' | 'budgetAmount' | 'cover';

export type TripFormErrors = Partial<Record<TripFormField, string>>;

export type DefaultCoverId =
  | 'playa'
  | 'ciudad'
  | 'montana'
  | 'aventura'
  | 'pareja'
  | 'familiar'
  | 'amigos'
  | 'solo'
  | 'cultura'
  | 'roadtrip'
  | 'naturaleza'
  | 'nieve'
  | 'relax'
  | 'rural';

export interface DefaultCoverOption {
  readonly id: DefaultCoverId;
  readonly label: string;
  readonly url: string;
}

/** Portadas locales en WebP empaquetadas en `public/assets/covers/` para funcionar 100% offline. */
export const DEFAULT_COVERS: readonly DefaultCoverOption[] = [
  { id: 'playa', label: 'Playa', url: '/assets/covers/playa.webp' },
  { id: 'ciudad', label: 'Ciudad', url: '/assets/covers/ciudad.webp' },
  { id: 'montana', label: 'Montaña', url: '/assets/covers/montana.webp' },
  { id: 'aventura', label: 'Aventura', url: '/assets/covers/aventura.webp' },
  { id: 'pareja', label: 'Pareja', url: '/assets/covers/pareja.webp' },
  { id: 'familiar', label: 'Familiar', url: '/assets/covers/familiar.webp' },
  { id: 'amigos', label: 'Amigos', url: '/assets/covers/amigos.webp' },
  { id: 'solo', label: 'Solo', url: '/assets/covers/solo.webp' },
  { id: 'cultura', label: 'Cultura', url: '/assets/covers/cultura.webp' },
  { id: 'roadtrip', label: 'Roadtrip', url: '/assets/covers/roadtrip.webp' },
  { id: 'naturaleza', label: 'Naturaleza', url: '/assets/covers/naturaleza.webp' },
  { id: 'nieve', label: 'Nieve', url: '/assets/covers/nieve.webp' },
  { id: 'relax', label: 'Relax', url: '/assets/covers/relax.webp' },
  { id: 'rural', label: 'Rural', url: '/assets/covers/rural.webp' },
];

/** Etiquetas de moneda de M02 (legacy l. 4150-4154 y 4225-4229; ampliadas ADR-024). */
export const CURRENCY_LABELS: Readonly<Record<Currency, string>> = Object.fromEntries(
  CURRENCIES.map((c) => [c, `${c} · ${CURRENCY_META[c].name}`]),
) as Readonly<Record<Currency, string>>;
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
    datesPending: false,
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
    datesPending: definition.dates.start === null || definition.dates.end === null,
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
    const membersMin = Math.min(MEMBERS_LIMIT, Math.max(1, value.membersMin + delta));
    return { membersMin, membersMax: Math.max(value.membersMax, membersMin) };
  }
  return {
    membersMin: value.membersMin,
    membersMax: Math.min(MEMBERS_LIMIT, Math.max(value.membersMin, value.membersMax + delta)),
  };
}

/**
 * Valida los campos obligatorios del formulario para el feedback inmediato en UI.
 * Todos los campos (título, fechas, integrantes, presupuesto > 0 y portada) son obligatorios.
 */
export function validateTripForm(value: TripFormValue, hasCover: boolean): TripFormErrors {
  const errors: TripFormErrors = {};

  if (!cleanText(value.title)) {
    errors.title = 'Escribe un título para el viaje.';
  }

  if (!value.datesPending) {
    const start = parseLocalDate(value.startDate);
    const end = parseLocalDate(value.endDate);
    if (!start) {
      errors.startDate = 'Elige la fecha de inicio.';
    }
    if (!end) {
      errors.endDate = 'Elige la fecha de regreso.';
    } else if (start && end < start) {
      errors.endDate = 'La fecha de regreso no puede ser anterior al inicio';
    }
  }

  const min = Math.trunc(value.membersMin);
  const max = Math.trunc(value.membersMax);
  if (!Number.isSafeInteger(min) || min < 1 || min > MEMBERS_LIMIT) {
    errors.membersMin = `El mínimo debe estar entre 1 y ${MEMBERS_LIMIT}.`;
  }
  if (!Number.isSafeInteger(max) || max < min || max > MEMBERS_LIMIT) {
    errors.membersMax =
      max < min
        ? 'El máximo no puede ser menor que el mínimo.'
        : `El máximo es ${MEMBERS_LIMIT} integrantes.`;
  }

  const amountText = value.budgetAmount.trim().replace(',', '.');
  if (amountText) {
    const num = Number(amountText);
    const parsed =
      Number.isFinite(num) && num > 0 ? moneyFromDecimal(num, value.budgetCurrency) : null;
    if (!parsed || !parsed.ok) {
      errors.budgetAmount = 'Escribe un importe mayor que 0.';
    }
  }

  if (!hasCover) {
    errors.cover = 'Elige o sube una foto de portada.';
  }

  return errors;
}

/**
 * Convierte el formulario en la entrada del dominio. Solo traduce formatos (fechas, importe a Money):
 * las reglas (RN-01 a RN-06) las valida `createTripDefinition`.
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
    startDate: value.datesPending ? null : parseLocalDate(value.startDate),
    endDate: value.datesPending ? null : parseLocalDate(value.endDate),
    membersMin: Math.trunc(value.membersMin),
    membersMax: Math.trunc(value.membersMax),
    baseCurrency: value.baseCurrency,
    budgetGoal,
    cover: keep.cover ?? null,
  });
}
