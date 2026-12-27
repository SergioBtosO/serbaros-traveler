import { computed, inject, Injectable, signal } from '@angular/core';
import type { NonBaseCurrency } from '@/shared/kernel/domain/currency';
import { isSavedWithoutReceipt } from '@/shared/kernel/application/receipt-validation';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { FileId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
  type ApprovalGateCheckKey,
  type ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import {
  ResetTripExchangeRates,
  SetTripExchangeRates,
} from '../application/exchange-rate.use-cases';
import {
  BalanceRouteSummaryReader,
  type BalanceRouteSummary,
} from '../application/balance-route-summary-reader';
import { ExpenseRecorder, type QuickExpenseInput } from '../application/expense-recorder';
import type { FinanceMember } from '../application/finance-ports';
import { GetTripBalanceQuery, type TripBalance } from '../application/get-trip-balance.query';
import {
  DeletePayment,
  GetPaymentReceipt,
  RegisterPayment,
} from '../application/payment.use-cases';
import type { ExpenseCategory, SettlementMode } from '../domain/finance-vocabulary';
import type { PaymentId, PaymentInput } from '../domain/payment';
import { financeErrorMessage } from './balance-labels';

export type BalanceLoadState = 'loading' | 'ready' | 'missing' | 'error';

/** D-70: aviso cuando se intenta registrar dinero con la ruta en borrador. */
export const DRAFT_LOCKED_MESSAGE =
  'La ruta está en borrador: apruébala en Reservas para registrar pagos, aportes o liquidaciones.';
export type BalanceTab = 'summary' | 'settle' | 'control' | 'fund' | 'subgroups';

/** Lo que se veía ya no es lo que hay guardado. */
const STALE = new Set(['FINANCE_CONFLICT', 'BOOKINGS_CHANGED_ELSEWHERE', 'PAYMENT_NOT_FOUND']);

/**
 * Estado reactivo de la pantalla Balance (P25, P26, M05 y tasas D-48). Solo invoca casos de uso y
 * encadena las escrituras para evitar colisiones de concurrencia optimista (O2).
 */
@Injectable()
export class BalanceStore {
  private readonly query = inject(GetTripBalanceQuery);
  private readonly registerPay = inject(RegisterPayment);
  private readonly recordExpense = inject(ExpenseRecorder);
  private readonly deletePay = inject(DeletePayment);
  private readonly getReceipt = inject(GetPaymentReceipt);
  private readonly setRatesUc = inject(SetTripExchangeRates);
  private readonly resetRatesUc = inject(ResetTripExchangeRates);
  private readonly approvalReader = inject(RouteApprovalReader);
  private readonly approvalCommands = inject(RouteApprovalCommands);
  private readonly routeSummaryReader = inject(BalanceRouteSummaryReader);

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  readonly state = signal<BalanceLoadState>('loading');
  /** D-70: «no aprobado» hasta que la puerta de Reservas diga lo contrario. */
  readonly routeApproved = signal(false);
  readonly routeSummary = signal<BalanceRouteSummary | null>(null);
  readonly gateSnapshot = signal<ApprovalGateSnapshot | null>(null);
  readonly approvingRoute = signal(false);
  readonly approvalNotice = signal<string | null>(null);
  readonly balance = signal<TripBalance | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly announcement = signal('');

  readonly tab = signal<BalanceTab>('settle');
  readonly settleMode = signal<SettlementMode>('simplified');
  readonly pairwiseMemberId = signal<'all' | MemberId>('all');
  readonly categoryFilter = signal<'all' | ExpenseCategory>('all');
  readonly payerFilter = signal<'all' | '__fund__' | MemberId>('all');

  /**
   * D-70: en «Borrador provisional» Balance solo simula. No se registran pagos, aportes ni
   * liquidaciones hasta aprobar la ruta en la puerta de Reservas.
   */
  readonly canRegisterPayment = computed(
    () => Boolean(this.balance()?.canRegisterPayment) && this.routeApproved(),
  );

  readonly members = computed(() => this.balance()?.members ?? []);
  readonly activeMembers = computed(() => this.members().filter((m) => m.status !== 'inactive'));
  readonly canAddExpense = computed(() => this.activeMembers().length >= 1);
  readonly isSettledBannerVisible = computed(() => {
    const b = this.balance();
    return Boolean(
      b &&
      b.members.length > 0 &&
      b.expenses.some((e) => e.kind === 'actual' && e.amount.amountMinor > 0) &&
      b.settlement.settled,
    );
  });

  readonly filteredTransfers = computed(() => {
    const b = this.balance();
    if (!b) return [];
    const list = this.settleMode() === 'pairwise' ? b.settlement.pairwise : b.settlement.simplified;
    const member = this.pairwiseMemberId();
    if (this.settleMode() === 'pairwise' && member !== 'all') {
      return list.filter((t) => t.from === member || t.to === member);
    }
    return list;
  });

  readonly filteredExpenses = computed(() => {
    const b = this.balance();
    if (!b) return [];
    const cat = this.categoryFilter();
    const payer = this.payerFilter();
    return b.expenses.filter((e) => {
      if (cat !== 'all' && e.category !== cat) return false;
      if (payer === '__fund__') return e.payer.kind === 'fund';
      if (payer !== 'all') return e.payer.kind === 'member' && e.payer.memberId === payer;
      return true;
    });
  });

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    try {
      const [data, approved, summary] = await Promise.all([
        this.query.execute(tripId),
        this.approvalReader.isApproved(tripId),
        this.routeSummaryReader.routeSummary(tripId),
      ]);
      if (this.tripId !== tripId) return;
      this.routeApproved.set(approved);
      this.routeSummary.set(summary);
      if (!data) {
        this.balance.set(null);
        this.state.set('missing');
        return;
      }
      this.balance.set(data);
      this.state.set('ready');
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  async reload(): Promise<void> {
    if (!this.tripId) return;
    try {
      const [data, approved, summary] = await Promise.all([
        this.query.execute(this.tripId),
        this.approvalReader.isApproved(this.tripId),
        this.routeSummaryReader.routeSummary(this.tripId),
      ]);
      this.routeApproved.set(approved);
      this.routeSummary.set(summary);
      if (data) this.balance.set(data);
      else this.state.set('missing');
    } catch {
      this.error.set('No se pudo recargar el balance.');
    }
  }

  async loadGateSnapshot(): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    const snap = await this.approvalReader.gateSnapshot(tripId);
    if (this.tripId === tripId) this.gateSnapshot.set(snap);
  }

  async toggleGateCheck(check: ApprovalGateCheckKey, value: boolean): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    await this.approvalCommands.toggleGateCheck(tripId, check, value);
    await Promise.all([this.loadGateSnapshot(), this.reload()]);
  }

  async approveRoute(): Promise<boolean> {
    const tripId = this.tripId;
    if (!tripId || this.approvingRoute()) return false;
    this.approvingRoute.set(true);
    this.error.set(null);
    try {
      const result = await this.approvalCommands.approve(tripId);
      if (this.tripId !== tripId) return false;
      if (!result.ok) {
        this.error.set(result.error.message);
        return false;
      }
      this.routeApproved.set(true);
      await this.reload();
      this.approvalNotice.set('Ruta aprobada · Datos sincronizados en Agenda y Balance');
      this.announcement.set('Ruta aprobada en Reservas.');
      return true;
    } finally {
      this.approvingRoute.set(false);
    }
  }

  clearApprovalNotice(): void {
    this.approvalNotice.set(null);
  }

  memberOf(id: MemberId): FinanceMember | null {
    return this.members().find((m) => m.id === id) ?? null;
  }

  memberName(id: MemberId): string {
    return this.memberOf(id)?.name ?? 'Integrante';
  }

  registerPayment(
    payment: PaymentInput,
    receipt: { readonly file: Blob; readonly name: string } | null,
  ): Promise<string | null> {
    if (!this.routeApproved()) return Promise.resolve(DRAFT_LOCKED_MESSAGE);
    return this.run(
      (tripId) => this.registerPay.execute({ tripId, payment, receipt }),
      () => (payment.type === 'partial' ? 'Pago parcial registrado' : 'Pago registrado con éxito'),
    );
  }

  registerQuickExpense(input: Omit<QuickExpenseInput, 'tripId'>): Promise<string | null> {
    return this.run(
      (tripId) => this.recordExpense.record({ ...input, tripId }),
      () =>
        input.direction === 'income'
          ? 'Ingreso o devolución registrado en el balance'
          : 'Gasto registrado en el balance',
    );
  }

  deletePayment(id: PaymentId): Promise<string | null> {
    if (!this.routeApproved()) return Promise.resolve(DRAFT_LOCKED_MESSAGE);
    return this.run(
      (tripId) => this.deletePay.execute(tripId, id),
      () => 'Pago eliminado del historial',
    );
  }

  setExchangeRates(
    rates: Readonly<Partial<Record<NonBaseCurrency, string>>>,
    seenTable: string,
  ): Promise<string | null> {
    return this.run(
      (tripId) => this.setRatesUc.execute({ tripId, rates, seenTable }),
      () => 'Tasas del viaje actualizadas (sin cambiar lo ya registrado)',
    );
  }

  resetExchangeRates(): Promise<string | null> {
    return this.run(
      (tripId) => this.resetRatesUc.execute(tripId),
      () => 'Tasas restablecidas a la tabla de referencia',
    );
  }

  loadReceiptBlob(fileId: FileId): Promise<Blob | null> {
    return this.tripId ? this.getReceipt.execute(this.tripId, fileId) : Promise.resolve(null);
  }

  private run<T>(
    op: (tripId: TripId) => Promise<Result<T, DomainError>>,
    message: (value: T) => string,
  ): Promise<string | null> {
    const tripId = this.tripId;
    if (!tripId) return Promise.resolve('No hay ningún viaje activo.');
    const task = this.queue.then(async (): Promise<string | null> => {
      this.busy.set(true);
      this.error.set(null);
      try {
        const result = await op(tripId);
        if (!result.ok) {
          // El texto dice que se han recargado: quien paga tiene que ver los saldos de ahora.
          if (STALE.has(result.error.code)) await this.reload();
          const msg = financeErrorMessage(result.error);
          this.error.set(msg);
          if (isSavedWithoutReceipt(result.error)) {
            await this.reload();
            return null;
          }
          return msg;
        }
        await this.reload();
        this.announcement.set(message(result.value));
        return null;
      } finally {
        this.busy.set(false);
      }
    });
    this.queue = task.catch(() => null);
    return task;
  }
}
