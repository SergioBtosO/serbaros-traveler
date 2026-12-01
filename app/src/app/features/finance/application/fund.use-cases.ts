import { ActivityLog, NoActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { memberRef, type ActivityNote } from '@/shared/kernel/domain/activity';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { BookingItemId, GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  closeFund,
  confirmContribution,
  contribute,
  hasContributionsOf,
  newCommonFund,
  removeContribution,
  reopenFund,
  settleDeficit,
  type CommonFund,
  type DeficitSettlement,
  type LegacyFundOrphans,
} from '../domain/common-fund';
import { toCalculationCurrency } from '../domain/exchange';
import { createContribution, type Contribution, type ContributionId } from '../domain/contribution';
import type { ExpenseCategory } from '../domain/finance-vocabulary';
import {
  computeFundStatement,
  hasDeficit,
  isRefundVisible,
  type FundStatement,
} from '../domain/fund-refund-calculator';
import type { ExpenseSource } from './expense-source';
import { CopyTripFund, FundMemberReferences } from './fund-contracts';
import { FundBalanceQuery, type FundBalance } from './fund-balance';
import type {
  CommonFundRepository,
  FundTripContext,
  FundTripMember,
  FundTripReader,
} from './fund-ports';
import { importLegacyFund } from './legacy-fund-import';
import type { LegacyFinancePayloadReader } from './legacy-finance-payload-reader';

const causeName = (cause: unknown) => (cause instanceof Error ? cause.name : 'error');

/** Errores de aplicación del fondo (códigos estables, hexagonal-architecture §11). */
export const FUND_APP_ERRORS = {
  tripNotFound: () => domainError('TRIP_NOT_FOUND', 'El viaje no existe o ya se eliminó'),
  memberNotFound: () => domainError('FUND_MEMBER_NOT_FOUND', 'Ese integrante no está en el viaje'),
  memberInactive: () =>
    domainError('FUND_MEMBER_INACTIVE', 'Un integrante de baja no puede hacer aportes nuevos'),
  notPersisted: (cause: unknown) =>
    domainError('FUND_NOT_PERSISTED', `No se pudo guardar el fondo: ${causeName(cause)}`),
  conflict: () =>
    domainError('FUND_CHANGED_ELSEWHERE', 'El fondo cambió en otra pestaña mientras lo editabas'),
};

const note = (text: string): ActivityNote => ({ category: 'balance', text });

// ─────────────────────────────── Workspace ───────────────────────────────

/** D-55: solo hay aviso si algún aporte quedó fuera. */
const orphansOf = (orphans: LegacyFundOrphans | undefined): LegacyFundOrphans | null =>
  orphans && orphans.count > 0 ? orphans : null;

/** Fondo de un viaje tal como se lee. */
export interface FundState {
  readonly fund: CommonFund;
  /** `false` si aún no está guardado (viaje sin fondo o payload legacy sin consumir). */
  readonly stored: boolean;
  /** El fondo sale del payload legacy (B1), todavía sin consumir. */
  readonly fromLegacy: boolean;
  /** D-55: aportes legacy de personas que ya no están en el viaje, o `null` si no hay. */
  readonly orphans: LegacyFundOrphans | null;
}

/**
 * Servicio de aplicación del fondo (como `BookingsWorkspace`). Lee el fondo guardado; si no lo hay y el
 * viaje trae payload legacy, lo convierte al vuelo (solo lectura). El primer comando lo **consume**:
 * guarda el fondo con su traza `legacyImport` (`localStorage#finance-fund-v1`) en la misma
 * transacción que el cambio, sin tocar `legacyPayloads` (ADR-005, B1). Control optimista (O2).
 */
export class FundWorkspace {
  constructor(
    private readonly funds: CommonFundRepository,
    private readonly legacy: LegacyFinancePayloadReader,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
    private readonly activity: ActivityLog = new NoActivityLog(),
  ) {}

  async read(tripId: TripId): Promise<FundState> {
    const fund = await this.funds.get(tripId);
    if (fund) {
      return {
        fund,
        stored: true,
        fromLegacy: false,
        orphans: orphansOf(fund.legacyImport?.orphans),
      };
    }
    const payload = await this.legacy.read(tripId).catch(() => null);
    if (payload && (payload.fund.contributions.length > 0 || payload.fund.closed)) {
      const imported = importLegacyFund(payload, this.clock.now(), this.clock.today());
      return {
        fund: imported.fund,
        stored: false,
        fromLegacy: true,
        orphans: orphansOf(imported.orphans),
      };
    }
    return {
      fund: newCommonFund(tripId, this.clock.now()),
      stored: false,
      fromLegacy: false,
      orphans: null,
    };
  }

  async edit<T>(
    tripId: TripId,
    change: (state: FundState) => Result<{ fund: CommonFund; value: T }, DomainError>,
    describe?: (before: FundState, value: T) => ActivityNote | null,
  ): Promise<Result<T, DomainError>> {
    let before: FundState | null = null;
    let outcome: Result<{ fund: CommonFund; value: T }, DomainError>;
    try {
      outcome = await this.tx.run(async () => {
        const state = await this.read(tripId);
        before = state;
        const changed = change(state);
        if (!changed.ok) return changed;
        if (!state.stored) await this.funds.save(state.fund);
        if (changed.value.fund !== state.fund) {
          await this.funds.save({
            ...changed.value.fund,
            meta: touch(state.fund.meta, this.clock.now()),
          });
        }
        return changed;
      });
    } catch (cause) {
      return err(
        cause instanceof ConcurrencyConflictError
          ? FUND_APP_ERRORS.conflict()
          : FUND_APP_ERRORS.notPersisted(cause),
      );
    }
    if (!outcome.ok) return outcome;
    if (before && describe) {
      const text = describe(before, outcome.value.value);
      if (text) {
        try {
          await this.activity.record(tripId, text);
        } catch {
          // Bitácora no disponible: el cambio ya está guardado.
        }
      }
    }
    return ok(outcome.value.value);
  }
}

// ─────────────────────────────── Gasto del fondo ───────────────────────────────

/** Gasto real pagado por el fondo (D-03, D-14), con su importe original y en EUR. */
export interface FundExpenseView {
  readonly itemId: BookingItemId;
  readonly title: string;
  readonly category: ExpenseCategory;
  readonly amount: Money;
  readonly amountEur: Money;
}

export interface FundSpendingResult {
  readonly spentEur: Money;
  readonly expenses: readonly FundExpenseView[];
}

/**
 * Gasto real (D-14) pagado por el fondo común. Cada partida real usa su `appliedRate` (D-48) y, si
 * no la tiene (datos previos a S06), cae a `LEGACY_2026_11` igual que `GetTripBalanceQuery`.
 */
export class FundSpending {
  constructor(private readonly expenses: ExpenseSource) {}

  async read(tripId: TripId): Promise<FundSpendingResult> {
    const set = await this.expenses.list(tripId);
    const expenses = set.expenses
      .filter((e) => e.kind === 'actual' && e.payer.kind === 'fund')
      .map((e) => ({
        itemId: e.itemId,
        title: e.title,
        category: e.category,
        amount: e.amount,
        amountEur: toCalculationCurrency(e.amount, e.appliedRate, LEGACY_2026_11),
      }));
    const spent = expenses.reduce((s, e) => s + e.amountEur.amountMinor, 0);
    return { spentEur: { amountMinor: spent, currency: 'EUR' }, expenses };
  }
}

// ─────────────────────────────── Comandos ───────────────────────────────

export interface ContributeInput {
  readonly tripId: TripId;
  readonly memberId: MemberId;
  readonly amount: Money;
  readonly date: LocalDate;
  readonly method: string;
  readonly notes: string;
}

/**
 * Comando Contribute («Aportar al fondo», M06, RN-61). Aportar cuenta como pago de esa persona
 * (**D-04**). Un integrante de baja no hace aportes nuevos (**D-16**). Guarda la tasa aplicada con la
 * tabla del viaje (**D-48**). Se permite con el fondo cerrado (paridad).
 */
export class Contribute {
  constructor(
    private readonly workspace: FundWorkspace,
    private readonly trips: FundTripReader,
    private readonly rates: ExchangeRateProvider,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: ContributeInput): Promise<Result<ContributionId, DomainError>> {
    const trip = await this.trips.read(input.tripId);
    if (!trip) return err(FUND_APP_ERRORS.tripNotFound());
    const member = trip.members.find((m) => m.id === input.memberId);
    if (!member) return err(FUND_APP_ERRORS.memberNotFound());
    if (member.status === 'inactive') return err(FUND_APP_ERRORS.memberInactive());
    const table = await this.rates.forTrip(input.tripId);
    const id = this.ids.next() as ContributionId;
    const made = createContribution({ ...input, id }, table);
    if (!made.ok) return made;
    return this.workspace.edit(
      input.tripId,
      ({ fund }) => {
        const next = contribute(fund, made.value);
        return next.ok ? ok({ fund: next.value, value: id }) : next;
      },
      () =>
        note(
          `Aporte al fondo común: ${memberRef(input.memberId)} (+${formatAmount(input.amount)})`,
        ),
    );
  }
}

/** Comando DeleteContribution (RN-63). La presentación confirma antes (**D-21**). */
export class DeleteContribution {
  constructor(private readonly workspace: FundWorkspace) {}

  execute(input: { tripId: TripId; contributionId: ContributionId }) {
    let removed: Contribution | undefined;
    return this.workspace.edit(
      input.tripId,
      ({ fund }) => {
        removed = fund.contributions.find((c) => c.id === input.contributionId);
        const next = removeContribution(fund, input.contributionId);
        return next.ok ? ok({ fund: next.value, value: null }) : next;
      },
      () =>
        removed
          ? note(
              `Aporte eliminado del fondo común: ${memberRef(removed.memberId)} (${formatAmount(removed.amount)})`,
            )
          : null,
    );
  }
}

/** Comando SetFundClosed: cerrar o reabrir el fondo (RN-62). No genera pagos ni bloquea movimientos. */
export class SetFundClosed {
  constructor(private readonly workspace: FundWorkspace) {}

  execute(input: { tripId: TripId; closed: boolean }) {
    return this.workspace.edit(
      input.tripId,
      ({ fund }) =>
        ok({
          fund:
            fund.closed === input.closed ? fund : input.closed ? closeFund(fund) : reopenFund(fund),
          value: null,
        }),
      (before) =>
        before.fund.closed === input.closed
          ? null
          : note(
              input.closed ? 'Fondo común cerrado y devolución calculada' : 'Fondo común reabierto',
            ),
    );
  }
}

/** Comando ConfirmContribution: un aporte pendiente (D-51) ya se ha hecho. */
export class ConfirmContribution {
  constructor(private readonly workspace: FundWorkspace) {}

  execute(input: { tripId: TripId; contributionId: ContributionId }) {
    let memberId: MemberId | undefined;
    return this.workspace.edit(
      input.tripId,
      ({ fund }) => {
        memberId = fund.contributions.find((c) => c.id === input.contributionId)?.memberId;
        const next = confirmContribution(fund, input.contributionId);
        return next.ok ? ok({ fund: next.value, value: null }) : next;
      },
      () => (memberId ? note(`Reintegro al fondo común hecho: ${memberRef(memberId)}`) : null),
    );
  }
}

/**
 * Comando SettleFundDeficit (**D-51**): registra el reintegro de un déficit adelantado fuera de la app.
 * Por defecto, un aporte pendiente por aportante con su parte (D-15); si consta quién lo adelantó, un
 * aporte pagado suyo por todo el déficit (cuenta como pago suyo, D-04). Quien lo adelantó puede estar de
 * baja: se registra algo que ya pasó, como un pago para liquidar (D-16).
 */
export class SettleFundDeficit {
  constructor(
    private readonly workspace: FundWorkspace,
    private readonly trips: FundTripReader,
    private readonly spending: FundSpending,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    tripId: TripId;
    mode: DeficitSettlement;
  }): Promise<Result<number, DomainError>> {
    const trip = await this.trips.read(input.tripId);
    if (!trip) return err(FUND_APP_ERRORS.tripNotFound());
    if (input.mode.kind === 'advanced-by') {
      const advancer = input.mode.memberId;
      if (!trip.members.some((m) => m.id === advancer)) {
        return err(FUND_APP_ERRORS.memberNotFound());
      }
    }
    const { spentEur } = await this.spending.read(input.tripId);
    const memberOrder = trip.members.map((m) => m.id);
    return this.workspace.edit(
      input.tripId,
      ({ fund }) => {
        const statement = computeFundStatement({ ...fund, spent: spentEur, memberOrder });
        const next = settleDeficit(fund, {
          statement,
          mode: input.mode,
          newId: () => this.ids.next() as ContributionId,
          date: this.clock.today(),
        });
        return next.ok
          ? ok({
              fund: next.value,
              value: next.value.contributions.length - fund.contributions.length,
            })
          : next;
      },
      () =>
        note(
          input.mode.kind === 'advanced-by'
            ? `Déficit del fondo adelantado por ${memberRef(input.mode.memberId)}`
            : 'Reintegro del déficit del fondo pendiente de los aportantes',
        ),
    );
  }
}

// ─────────────────────────────── Consultas ───────────────────────────────

/** Integrante tal como lo pinta el fondo. `known: false` si ya no está en el viaje. */
export interface FundPersonView {
  readonly id: MemberId;
  readonly name: string;
  readonly color: string;
  readonly inactive: boolean;
  readonly known: boolean;
}

export interface ContributionView {
  readonly contribution: Contribution;
  readonly member: FundPersonView;
}

export interface FundPositionView {
  readonly member: FundPersonView;
  readonly contributed: Money;
  readonly pending: Money;
  readonly refundShare: Money;
  readonly imputed: Money;
  /** Porcentaje entero half-up de lo aportado (R5), como el legacy en la devolución. */
  readonly percent: number;
}

/** Todo lo que pinta P27. Importes en EUR salvo el original de cada aporte y gasto. */
export interface FundOverview {
  readonly tripId: TripId;
  readonly statement: FundStatement;
  readonly refundVisible: boolean;
  readonly deficit: boolean;
  /** Aportes del más reciente al más antiguo (paridad, L10781). */
  readonly contributions: readonly ContributionView[];
  readonly positions: readonly FundPositionView[];
  readonly expenses: readonly FundExpenseView[];
  /** Integrantes que pueden aportar (activos, D-16), en orden de alta. */
  readonly contributors: readonly FundTripMember[];
  /** Todos los integrantes en orden de alta (quién adelantó el déficit, D-51). */
  readonly members: readonly FundTripMember[];
  readonly fromLegacy: boolean;
  /** D-55: aportes legacy no importados (aviso en P27). */
  readonly legacyOrphans: LegacyFundOrphans | null;
}

function personOf(trip: FundTripContext, id: MemberId): FundPersonView {
  const m = trip.members.find((x) => x.id === id);
  return m
    ? { id, name: m.name, color: m.color, inactive: m.status === 'inactive', known: true }
    : { id, name: 'Integrante', color: '#94a3b8', inactive: false, known: false };
}

/** Porcentaje entero half-up (R5). */
const percentOf = (part: number, total: number) =>
  total > 0 ? Math.floor((part * 100) / total + 0.5) : 0;

/** GetFundOverviewQuery: lo que pinta la pestaña Fondo común (P27). */
export class GetFundOverviewQuery {
  constructor(
    private readonly workspace: FundWorkspace,
    private readonly trips: FundTripReader,
    private readonly spending: FundSpending,
  ) {}

  async execute(tripId: TripId): Promise<FundOverview | null> {
    const trip = await this.trips.read(tripId);
    if (!trip) return null;
    const [state, spending] = await Promise.all([
      this.workspace.read(tripId),
      this.spending.read(tripId),
    ]);
    const statement = computeFundStatement({
      ...state.fund,
      spent: spending.spentEur,
      memberOrder: trip.members.map((m) => m.id),
    });
    return {
      tripId,
      statement,
      refundVisible: isRefundVisible(statement),
      deficit: hasDeficit(statement),
      contributions: [...state.fund.contributions]
        .reverse()
        .map((contribution) => ({ contribution, member: personOf(trip, contribution.memberId) })),
      positions: statement.members.map((p) => ({
        member: personOf(trip, p.memberId),
        contributed: p.contributed,
        pending: p.pending,
        refundShare: p.refundShare,
        imputed: p.imputed,
        percent: percentOf(p.contributed.amountMinor, statement.contributed.amountMinor),
      })),
      expenses: spending.expenses,
      contributors: trip.members.filter((m) => m.status !== 'inactive'),
      members: trip.members,
      fromLegacy: state.fromLegacy,
      legacyOrphans: state.orphans,
    };
  }
}

/** Implementación de `FundBalanceQuery` (contrato con saldos, `fund-balance.ts`). */
export class WorkspaceFundBalanceQuery extends FundBalanceQuery {
  constructor(private readonly workspace: FundWorkspace) {
    super();
  }

  async execute(
    tripId: TripId,
    spentEur: Money,
    memberOrder: readonly MemberId[],
  ): Promise<FundBalance> {
    const { fund } = await this.workspace.read(tripId);
    return { tripId, ...computeFundStatement({ ...fund, spent: spentEur, memberOrder }) };
  }
}

/** Parte del fondo de `HasMemberFinanceReferencesQuery` (D-16). Cuenta también el fondo legacy. */
export class WorkspaceFundMemberReferences extends FundMemberReferences {
  constructor(private readonly workspace: FundWorkspace) {
    super();
  }

  async hasContributions(tripId: TripId, memberId: MemberId): Promise<boolean> {
    const { fund } = await this.workspace.read(tripId);
    return hasContributionsOf(fund, memberId);
  }
}

/**
 * Parte del fondo de `CopyTripFinance` (DuplicateTrip): copia el fondo con ids de aporte nuevos. Solo copia un fondo ya guardado: si el original aún
 * no estaba consumido, `DuplicateTrip` ya copia el payload legacy (`fund`, con ids nuevos, #53) y la
 * copia lo leerá y consumirá por su cuenta. Copiarlo aquí también lo duplicaría. Si el original ya lo
 * consumió, la copia conserva su traza `legacyImport` (`localStorage#finance-fund-v1`) y, al estar
 * guardada, no vuelve a leer el payload bruto que `DuplicateTrip` copia siempre.
 *
 * TODO(S06, bloqueante, fix de finance-saldos tras el #56): `copyTrip` da ids nuevos a los integrantes
 * y `DuplicateTrip` llama a esta copia antes, sin mapa de integrantes. Hoy los aportes de la copia
 * apuntan a los integrantes del original. El fix pasa el mapa por `CopyTripFinance` → `CopyTripFund`
 * y remapea `memberId`.
 */
export class WorkspaceCopyTripFund extends CopyTripFund {
  constructor(
    private readonly funds: CommonFundRepository,
    private readonly ids: IdGenerator,
  ) {
    super();
  }

  async execute(from: TripId, to: TripId, at: Instant): Promise<void> {
    const fund = await this.funds.get(from);
    if (!fund) return;
    await this.funds.save({
      ...fund,
      tripId: to,
      contributions: fund.contributions.map((c) => ({
        ...c,
        id: this.ids.next() as ContributionId,
      })),
      meta: newMetadata(at),
    });
  }
}

// ─────────────────────────────── Grupos (P28) ───────────────────────────────

export interface GroupView {
  readonly id: string;
  readonly name: string;
  readonly types: readonly string[];
  readonly members: readonly FundPersonView[];
  /** `trip`: `Trip.groups`. `legacy`: subgrupo leído del payload, aún sin pasar a `Trip.groups`. */
  readonly source: 'trip' | 'legacy';
}

/**
 * GetTripGroupsQuery (P28, solo vista): los grupos del viaje (`Trip.groups`) y los subgrupos legacy
 * que siguen en el payload (S06-arranque §3). Un subgrupo legacy con el mismo nombre y las mismas
 * personas que un grupo del viaje no se repite. Los grupos no cambian el reparto (paridad).
 */
export class GetTripGroupsQuery {
  constructor(
    private readonly trips: FundTripReader,
    private readonly legacy: LegacyFinancePayloadReader,
  ) {}

  async execute(tripId: TripId): Promise<readonly GroupView[] | null> {
    const trip = await this.trips.read(tripId);
    if (!trip) return null;
    const own: GroupView[] = trip.groups.map((g) => ({
      id: g.id,
      name: g.name,
      types: g.types,
      members: g.memberIds.map((id) => personOf(trip, id)),
      source: 'trip',
    }));
    const payload = await this.legacy.read(tripId).catch(() => null);
    if (!payload) return own;
    const legacyToNew = new Map(Object.entries(payload.idMap).map(([id, l]) => [l, id]));
    const signature = (name: string, ids: readonly string[]) =>
      `${name.trim().toLowerCase()}|${[...ids].sort().join(',')}`;
    const known = new Set(
      own.map((g) =>
        signature(
          g.name,
          g.members.map((m) => m.id),
        ),
      ),
    );
    const legacy: GroupView[] = payload.subgroups
      .map((s, index) => {
        const ids = s.memberIds
          .map((l) => legacyToNew.get(l))
          .filter((id): id is string => !!id) as MemberId[];
        return {
          id: `legacy:${s.id || index}` as GroupId,
          name: s.name.trim() || 'Grupo',
          types: s.types,
          members: ids.map((id) => personOf(trip, id)),
          source: 'legacy' as const,
        };
      })
      .filter((g) => g.members.length > 0)
      .filter(
        (g) =>
          !known.has(
            signature(
              g.name,
              g.members.map((m) => m.id),
            ),
          ),
      );
    return [...own, ...legacy];
  }
}
