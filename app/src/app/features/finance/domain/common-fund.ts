import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, type EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { createContribution, type Contribution, type ContributionId } from './contribution';
import type { FundStatement } from './fund-refund-calculator';

/**
 * Traza del consumo del fondo legacy (`booking.fund`, ADR-005, B1): el `MigrationRecord` propio del
 * fondo. Va dentro del agregado porque finance solo escribe sus tablas (DR-13c), como `legacyImport`
 * en `BookingGate`.
 */
export interface FundLegacyImport {
  readonly sourceKey: 'localStorage#finance-fund-v1';
  readonly checksum: string;
  readonly contributions: number;
  readonly at: Instant;
  /**
   * **D-55**: aportes legacy de personas que ya no están en el viaje (fuera del `idMap`). No se
   * importan; se guardan aquí para seguir avisando después de consumir el fondo. Opcional: los
   * registros anteriores a D-55 no lo llevan.
   */
  readonly orphans?: LegacyFundOrphans;
}

/** D-55: cuántos aportes legacy no se importaron y cuánto sumaban, en EUR. */
export interface LegacyFundOrphans {
  readonly count: number;
  readonly amountEur: Money;
}

/**
 * **CommonFund** (agregado, uno por viaje, domain-model §4.5). Los aportes van dentro: el cierre, el
 * sobrante y el déficit (D-04, D-15) tienen que ver un conjunto coherente en una sola escritura.
 * Cerrar no bloquea movimientos (paridad, legacy L11042): solo cambia lo que se muestra (RN-62).
 */
export interface CommonFund {
  readonly tripId: TripId;
  readonly closed: boolean;
  /** En orden de alta. */
  readonly contributions: readonly Contribution[];
  readonly legacyImport: FundLegacyImport | null;
  readonly meta: EntityMetadata;
}

export const FUND_ERRORS = {
  duplicated: () => domainError('CONTRIBUTION_DUPLICATED', 'Ese aporte ya está registrado'),
  notFound: () => domainError('CONTRIBUTION_NOT_FOUND', 'El aporte ya no existe'),
  notPending: () => domainError('CONTRIBUTION_NOT_PENDING', 'El aporte ya está pagado'),
  noDeficit: () => domainError('FUND_NO_DEFICIT', 'El fondo no tiene déficit'),
  noContributors: () =>
    domainError(
      'FUND_DEFICIT_NO_CONTRIBUTORS',
      'Nadie ha aportado: indica quién adelantó el dinero',
    ),
};

export function newCommonFund(tripId: TripId, at: Instant): CommonFund {
  return { tripId, closed: false, contributions: [], legacyImport: null, meta: newMetadata(at) };
}

/** RN-61, **D-04**: aportar cuenta como pago de esa persona. Se permite con el fondo cerrado. */
export function contribute(
  fund: CommonFund,
  contribution: Contribution,
): Result<CommonFund, DomainError> {
  if (fund.contributions.some((c) => c.id === contribution.id))
    return err(FUND_ERRORS.duplicated());
  return ok({ ...fund, contributions: [...fund.contributions, contribution] });
}

/** Quita un aporte. La confirmación (D-21) la pide la presentación antes. */
export function removeContribution(
  fund: CommonFund,
  id: ContributionId,
): Result<CommonFund, DomainError> {
  if (!fund.contributions.some((c) => c.id === id)) return err(FUND_ERRORS.notFound());
  return ok({ ...fund, contributions: fund.contributions.filter((c) => c.id !== id) });
}

/** D-51: el aportante ya ha puesto su parte pendiente. */
export function confirmContribution(
  fund: CommonFund,
  id: ContributionId,
): Result<CommonFund, DomainError> {
  const target = fund.contributions.find((c) => c.id === id);
  if (!target) return err(FUND_ERRORS.notFound());
  if (target.status !== 'pending') return err(FUND_ERRORS.notPending());
  return ok({
    ...fund,
    contributions: fund.contributions.map((c) => (c.id === id ? { ...c, status: 'paid' } : c)),
  });
}

/** RN-62: cerrar el fondo muestra la devolución del sobrante. No genera pagos ni bloquea nada. */
export const closeFund = (fund: CommonFund): CommonFund => ({ ...fund, closed: true });
export const reopenFund = (fund: CommonFund): CommonFund => ({ ...fund, closed: false });

/**
 * Cómo se registra el reintegro de un déficit adelantado fuera de la app (**D-51**):
 * - `pending-shares` (por defecto): un aporte `pending` por aportante, con su parte del déficit (D-15).
 * - `advanced-by`: consta quién adelantó el dinero; se registra como aporte pagado suyo por todo el
 *   déficit, que cuenta como pago suyo (D-04).
 */
export type DeficitSettlement =
  | { readonly kind: 'pending-shares' }
  | { readonly kind: 'advanced-by'; readonly memberId: MemberId };

export interface SettleDeficitInput {
  /** Estado actual del fondo (`computeFundStatement` con el gasto real del fondo). */
  readonly statement: FundStatement;
  readonly mode: DeficitSettlement;
  readonly newId: () => ContributionId;
  readonly date: LocalDate;
}

/**
 * Registra el reintegro de un déficit (**D-51**). Los importes van en EUR, la moneda en que se calcula
 * el déficit, así que no hay conversión (tasa 1/1). El saldo del fondo queda en 0 y los aportes
 * imputados no cambian: lo que D-15 ya imputaba ahora queda registrado.
 */
export function settleDeficit(
  fund: CommonFund,
  input: SettleDeficitInput,
): Result<CommonFund, DomainError> {
  const deficit = -input.statement.balance.amountMinor;
  if (deficit <= 0) return err(FUND_ERRORS.noDeficit());
  const entries =
    input.mode.kind === 'advanced-by'
      ? [
          {
            memberId: input.mode.memberId,
            amountMinor: deficit,
            origin: 'deficit-advance' as const,
          },
        ]
      : input.statement.members
          .filter((p) => p.refundShare.amountMinor < 0)
          .map((p) => ({
            memberId: p.memberId,
            amountMinor: -p.refundShare.amountMinor,
            origin: 'deficit-share' as const,
          }));
  if (entries.length === 0) return err(FUND_ERRORS.noContributors());
  const added: Contribution[] = [];
  for (const entry of entries) {
    const made = createContribution({
      id: input.newId(),
      memberId: entry.memberId,
      amount: { amountMinor: entry.amountMinor, currency: 'EUR' },
      date: input.date,
      method: 'Otro',
      notes: entry.origin === 'deficit-share' ? 'Reintegro del déficit' : 'Déficit adelantado',
      status: entry.origin === 'deficit-share' ? 'pending' : 'paid',
      origin: entry.origin,
    });
    if (!made.ok) return made;
    added.push(made.value);
  }
  return ok({ ...fund, contributions: [...fund.contributions, ...added] });
}

/** ¿El integrante tiene aportes? (D-16: entonces trips ofrece la baja en lugar del borrado). */
export const hasContributionsOf = (fund: CommonFund, memberId: MemberId): boolean =>
  fund.contributions.some((c) => c.memberId === memberId);
