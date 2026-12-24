import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import {
  convertMoney,
  LEGACY_2026_11,
  type AppliedExchangeRate,
  type ExchangeRateTable,
} from '@/shared/kernel/domain/exchange-rates';
import type { Id } from '@/shared/kernel/domain/id';
import type { MemberId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { cleanText } from '@/shared/kernel/domain/text';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { ContributionStatus } from './finance-vocabulary';

/** Id de un aporte al fondo. Solo vive dentro de `CommonFund`, así que no va en el kernel. */
export type ContributionId = Id<'Contribution'>;

/**
 * Por qué existe el aporte:
 * - `manual`: lo registra alguien con «Aportar al fondo» (RN-61).
 * - `deficit-share`: parte del déficit que le toca a un aportante (D-15). Nace `pending` (**D-51**).
 * - `deficit-advance`: alguien adelantó el déficit fuera de la app. Cuenta como pago suyo (**D-51**).
 */
export const CONTRIBUTION_ORIGINS = ['manual', 'deficit-share', 'deficit-advance'] as const;
export type ContributionOrigin = (typeof CONTRIBUTION_ORIGINS)[number];

export const CONTRIBUTION_METHOD_MAX = 40;
export const CONTRIBUTION_NOTES_MAX = 200;

/**
 * **Contribution** (entidad dentro de `CommonFund`, domain-model §4.5). Aportar al fondo cuenta como
 * pago de esa persona (**D-04**). `amount` va en la moneda en que se aportó; `amountEur` es su valor en
 * la moneda de cálculo, convertido **una sola vez** al registrarlo (D-13, R2) con la tabla del viaje,
 * y `appliedRate` guarda la tasa usada (**D-48**): cambiar después las tasas no lo mueve.
 */
export interface Contribution {
  readonly id: ContributionId;
  readonly memberId: MemberId;
  readonly amount: Money;
  readonly amountEur: Money;
  readonly appliedRate: AppliedExchangeRate;
  readonly date: LocalDate;
  readonly method: string;
  readonly notes: string;
  readonly status: ContributionStatus;
  readonly origin: ContributionOrigin;
  /** Id `fc_…` del legacy (solo traza, ADR-019). */
  readonly legacyId: string | null;
  /** Solo en la cuenta: un `editor` borra únicamente los suyos (`D-90`). */
  readonly recordedByMe?: boolean;
}

export interface ContributionInput {
  readonly id: ContributionId;
  readonly memberId: MemberId;
  readonly amount: Money;
  readonly date: LocalDate;
  readonly method: string;
  readonly notes: string;
  readonly status?: ContributionStatus;
  readonly origin?: ContributionOrigin;
  readonly legacyId?: string | null;
}

/** Tasa aplicada de `from` a EUR como fracción exacta en texto (`"100/108"`). */
function appliedRateToEur(value: Money, table: ExchangeRateTable): AppliedExchangeRate {
  const from = table.rates[value.currency];
  const to = table.rates.EUR;
  return {
    tableVersion: table.version,
    from: value.currency,
    to: 'EUR',
    rate: `${to.numerator * from.denominator}/${to.denominator * from.numerator}`,
  };
}

export function createContribution(
  input: ContributionInput,
  table: ExchangeRateTable = LEGACY_2026_11,
): Result<Contribution, DomainError> {
  if (input.amount.amountMinor <= 0) {
    return err(
      domainError('CONTRIBUTION_AMOUNT_NOT_POSITIVE', 'El aporte tiene que ser mayor que 0'),
    );
  }
  const method = cleanText(input.method);
  if (!method) return err(domainError('CONTRIBUTION_METHOD_EMPTY', 'Elige el medio del aporte'));
  if (method.length > CONTRIBUTION_METHOD_MAX) {
    return err(
      domainError('CONTRIBUTION_METHOD_TOO_LONG', `Máximo ${CONTRIBUTION_METHOD_MAX} caracteres`),
    );
  }
  const notes = cleanText(input.notes);
  if (notes.length > CONTRIBUTION_NOTES_MAX) {
    return err(
      domainError('CONTRIBUTION_NOTES_TOO_LONG', `Máximo ${CONTRIBUTION_NOTES_MAX} caracteres`),
    );
  }
  return ok({
    id: input.id,
    memberId: input.memberId,
    amount: input.amount,
    amountEur: convertMoney(input.amount, 'EUR', table),
    appliedRate: appliedRateToEur(input.amount, table),
    date: input.date,
    method,
    notes,
    status: input.status ?? 'paid',
    origin: input.origin ?? 'manual',
    legacyId: input.legacyId ?? null,
  });
}
