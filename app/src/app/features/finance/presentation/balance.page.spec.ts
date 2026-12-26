import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { BookingItemId, GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type { PaymentId } from '../domain/payment';
import type { Money } from '@/shared/kernel/domain/money';
import { ok } from '@/shared/kernel/domain/result';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
} from '@/shared/kernel/application/approval-gate';
import { BalanceRouteSummaryReader } from '../application/balance-route-summary-reader';
import { ExpenseRecorder } from '../application/expense-recorder';
import {
  ResetTripExchangeRates,
  SetTripExchangeRates,
} from '../application/exchange-rate.use-cases';
import { ExpenseSource } from '../application/expense-source';
import { FinanceTripReader } from '../application/finance-ports';
import { FundBalanceQuery, WorkspaceFundBalanceSource } from '../application/fund-balance';
import { FundBalanceSource } from '../application/fund-balance-source';
import { CommonFundRepository, FundTripReader } from '../application/fund-ports';
import {
  ConfirmContribution,
  Contribute,
  DeleteContribution,
  FundSpending,
  FundWorkspace,
  GetFundOverviewQuery,
  GetTripGroupsQuery,
  SetFundClosed,
  SettleFundDeficit,
  WorkspaceFundBalanceQuery,
} from '../application/fund.use-cases';
import { GetTripBalanceQuery } from '../application/get-trip-balance.query';
import { LegacyFinancePayloadReader } from '../application/legacy-finance-payload-reader';
import {
  DeletePayment,
  GetPaymentReceipt,
  RegisterPayment,
} from '../application/payment.use-cases';
import { PaymentsWorkspace } from '../application/payments-workspace';
import { rateBetween, tripRateTable } from '../domain/exchange';
import {
  InMemoryCommonFundRepository,
  StubFundTripReader,
  StubLegacyFinancePayloadReader,
} from '../testing/in-memory-fund';
import {
  InMemoryExchangeRateProvider,
  InMemoryExpenseSource,
  InMemoryFinanceTripReader,
  InMemoryLegacyFinancePayloadReader,
  InMemoryPaymentRepository,
  InMemoryPaymentsMigrationLog,
  InMemoryTripExchangeRatesRepository,
} from '../testing/in-memory-saldos';
import { BalancePage } from './balance.page';
import { BalanceStore, DRAFT_LOCKED_MESSAGE } from './balance.store';

const TRIP_1 = '00000000-0000-4000-8000-000000000101' as TripId;
const ANA = '00000000-0000-4000-8000-000000000201' as MemberId;
const LUIS = '00000000-0000-4000-8000-000000000202' as MemberId;
const ITEM_1 = '00000000-0000-4000-8000-000000000301' as BookingItemId;
const ITEM_2 = '00000000-0000-4000-8000-000000000302' as BookingItemId;
const eur = (amountMinor: number): Money => ({ amountMinor, currency: 'EUR' });

async function renderBalance(approved = true) {
  let isApproved = approved;
  const clock = new FixedClock('2026-11-30T10:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const tx = new ImmediateTransactionRunner();
  const activity = new RecordingActivityLog();
  const files = new InMemoryFileStorage();
  const trips = new InMemoryFinanceTripReader();
  const expenses = new InMemoryExpenseSource();
  const paymentsRepo = new InMemoryPaymentRepository();
  const ratesRepo = new InMemoryTripExchangeRatesRepository();
  const rates = new InMemoryExchangeRateProvider(ratesRepo);
  const migrations = new InMemoryPaymentsMigrationLog();
  const legacy = new InMemoryLegacyFinancePayloadReader();
  const fundsRepo = new InMemoryCommonFundRepository();
  const fundTrips = new StubFundTripReader();
  const fundLegacy = new StubLegacyFinancePayloadReader();

  trips.trips.set(TRIP_1, {
    tripId: TRIP_1,
    displayCurrency: 'EUR',
    members: [
      { id: ANA, name: 'Ana', status: 'confirmed', color: '#38bdf8' },
      { id: LUIS, name: 'Luis', status: 'confirmed', color: '#f59e0b' },
    ],
  });
  fundTrips.trips.set(TRIP_1, {
    members: [
      { id: ANA, name: 'Ana', color: '#38bdf8', status: 'confirmed' },
      { id: LUIS, name: 'Luis', color: '#f59e0b', status: 'confirmed' },
    ],
    groups: [
      {
        id: '00000000-0000-4000-8000-000000000401' as GroupId,
        name: 'Pareja Norte',
        types: ['Pareja'],
        memberIds: [ANA, LUIS],
      },
    ],
  });
  const fundWorkspace = new FundWorkspace(fundsRepo, fundLegacy, tx, clock, activity);
  const fundSpending = new FundSpending(expenses);
  const fundBalanceQuery = new WorkspaceFundBalanceQuery(fundWorkspace);
  const fund = new WorkspaceFundBalanceSource(fundBalanceQuery);
  expenses.sets.set(TRIP_1, {
    headcount: 2,
    expenses: [
      {
        itemId: ITEM_1,
        title: 'Hotel Centro',
        category: 'lodging',
        amount: eur(10_000),
        appliedRate: rateBetween(LEGACY_2026_11, 'EUR', 'EUR'),
        payer: { kind: 'member', memberId: ANA },
        participants: [ANA, LUIS],
        kind: 'actual',
        legacyId: null,
      },
      {
        itemId: ITEM_2,
        title: 'Cena pendiente',
        category: 'food',
        amount: eur(4_000),
        appliedRate: rateBetween(LEGACY_2026_11, 'EUR', 'EUR'),
        payer: { kind: 'none' },
        participants: [ANA, LUIS],
        kind: 'planned',
        legacyId: null,
      },
    ],
  });

  const workspace = new PaymentsWorkspace(paymentsRepo, legacy, migrations, files, ids, tx, clock);
  const balanceQuery = new GetTripBalanceQuery(trips, expenses, workspace, rates, fund);

  await TestBed.configureTestingModule({
    imports: [BalancePage],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ tripId: TRIP_1 })),
          pathFromRoot: [{ snapshot: { paramMap: convertToParamMap({ tripId: TRIP_1 }) } }],
        },
      },
      { provide: Clock, useValue: clock },
      { provide: IdGenerator, useValue: ids },
      { provide: TransactionRunner, useValue: tx },
      { provide: ActivityLog, useValue: activity },
      { provide: FileStorage, useValue: files },
      { provide: FinanceTripReader, useValue: trips },
      { provide: ExpenseSource, useValue: expenses },
      {
        provide: ExpenseRecorder,
        useValue: {
          record: async () => ok('00000000-0000-4000-8000-000000000999' as BookingItemId),
        } satisfies ExpenseRecorder,
      },
      { provide: ExchangeRateProvider, useValue: rates },
      { provide: FundBalanceSource, useValue: fund },
      { provide: FundBalanceQuery, useValue: fundBalanceQuery },
      { provide: CommonFundRepository, useValue: fundsRepo },
      { provide: FundTripReader, useValue: fundTrips },
      { provide: LegacyFinancePayloadReader, useValue: fundLegacy },
      { provide: FundWorkspace, useValue: fundWorkspace },
      { provide: FundSpending, useValue: fundSpending },
      {
        provide: GetFundOverviewQuery,
        useValue: new GetFundOverviewQuery(fundWorkspace, fundTrips, fundSpending),
      },
      { provide: Contribute, useValue: new Contribute(fundWorkspace, fundTrips, rates, ids) },
      { provide: DeleteContribution, useValue: new DeleteContribution(fundWorkspace) },
      { provide: SetFundClosed, useValue: new SetFundClosed(fundWorkspace) },
      { provide: ConfirmContribution, useValue: new ConfirmContribution(fundWorkspace) },
      {
        provide: SettleFundDeficit,
        useValue: new SettleFundDeficit(fundWorkspace, fundTrips, fundSpending, ids, clock),
      },
      { provide: GetTripGroupsQuery, useValue: new GetTripGroupsQuery(fundTrips, fundLegacy) },
      { provide: GetTripBalanceQuery, useValue: balanceQuery },
      {
        provide: BalanceRouteSummaryReader,
        useValue: {
          routeSummary: async () => ({ routeName: 'Ruta Norte', stops: 2, nights: 3 }),
        } satisfies BalanceRouteSummaryReader,
      },
      {
        provide: RouteApprovalReader,
        useValue: {
          isApproved: async () => isApproved,
          gateSnapshot: async () => ({
            routeApproved: true,
            budgetApproved: true,
            membersConfirmed: true,
            routeName: 'Ruta Norte',
            stopsCount: 2,
            legsCount: 1,
            estimateLabel: '300 € / pers',
            confirmedCount: 2,
            hasDates: true,
          }),
        } satisfies RouteApprovalReader,
      },
      {
        provide: RouteApprovalCommands,
        useValue: {
          toggleGateCheck: async () => undefined,
          approve: async () => {
            isApproved = true;
            return ok(2);
          },
        } satisfies RouteApprovalCommands,
      },
      {
        provide: RegisterPayment,
        useValue: new RegisterPayment(
          trips,
          workspace,
          paymentsRepo,
          rates,
          files,
          ids,
          tx,
          clock,
          activity,
        ),
      },
      {
        provide: DeletePayment,
        useValue: new DeletePayment(workspace, paymentsRepo, files, tx, activity),
      },
      { provide: GetPaymentReceipt, useValue: new GetPaymentReceipt(files) },
      {
        provide: SetTripExchangeRates,
        useValue: new SetTripExchangeRates(trips, ratesRepo, clock, activity),
      },
      {
        provide: ResetTripExchangeRates,
        useValue: new ResetTripExchangeRates(ratesRepo, activity),
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(BalancePage);
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  return { fixture, settle, ratesRepo };
}

describe('BalancePage (P25, P26, M05, D-48, D-50)', () => {
  afterEach(() =>
    document
      .querySelectorAll('z-dialog-container, .cdk-overlay-container')
      .forEach((n) => n.remove()),
  );

  it('muestra saldos, liquida con M05 pre-rellenado y elimina pago tras confirmación D-21', async () => {
    const { fixture, settle } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-tab="summary"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="bal-kpi-actual"]')?.textContent).toContain('100,00');
    expect(el.querySelector('[data-testid="bal-kpi-pending"]')?.textContent).toContain('50,00');
    expect(el.querySelector('[data-testid="balance-summary-card"]')).not.toBeNull();
    (el.querySelector('[data-tab="settle"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="transfer-card"]')?.textContent).toContain('Luis');

    // Abrir M05 desde la transferencia sugerida: pre-rellena 50.00.
    (el.querySelector('[data-testid="transfer-register-payment"]') as HTMLButtonElement).click();
    await settle();

    const amountInput = document.querySelector('#payment-amount') as HTMLInputElement;
    expect(amountInput.value).toBe('50.00');
    (document.querySelector('[data-testid="payment-submit"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="settled-banner"]')?.textContent).toContain(
      '¡Cuentas saldadas!',
    );
    expect(el.querySelectorAll('[data-testid="payment-row"]')).toHaveLength(1);

    // Eliminar pago pide confirmación (D-21, RN-63).
    (el.querySelector('[data-testid="payment-delete-btn"]') as HTMLButtonElement).click();
    await settle();

    const okBtn = document.querySelector('[data-testid="confirm-dialog-ok"]') as HTMLButtonElement;
    expect(okBtn).not.toBeNull();
    okBtn.click();
    await settle();

    expect(el.querySelectorAll('[data-testid="payment-row"]')).toHaveLength(0);
    expect(el.querySelector('[data-testid="settled-banner"]')).toBeNull();
  });

  it('si los saldos cambiaron en otro sitio, se recargan solos y lo dice (TV2-020)', async () => {
    const { fixture, settle } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-tab="settle"]') as HTMLButtonElement).click();
    await settle();
    vi.spyOn(TestBed.inject(RegisterPayment), 'execute').mockResolvedValue({
      ok: false,
      error: { code: 'FINANCE_CONFLICT', message: '' },
    });
    const read = vi.spyOn(TestBed.inject(GetTripBalanceQuery), 'execute');
    (el.querySelector('[data-testid="transfer-register-payment"]') as HTMLButtonElement).click();
    await settle();
    (document.querySelector('[data-testid="payment-submit"]') as HTMLButtonElement).click();
    await settle();
    expect(read).toHaveBeenCalled();
    expect(document.body.textContent).toContain('recargado');
  });

  it('muestra Control de gastos (P26) con real vs previsto y filtro por categoría', async () => {
    const { fixture, settle } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-tab="control"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="control-actual-total"]')?.textContent).toContain(
      '100,00',
    );
    expect(el.querySelector('[data-testid="control-planned-total"]')?.textContent).toContain(
      '40,00',
    );
    expect(el.querySelectorAll('[data-testid="expense-row"]')).toHaveLength(2);

    const catSelect = el.querySelector('#control-filter-category') as HTMLSelectElement;
    catSelect.value = 'lodging';
    catSelect.dispatchEvent(new Event('change'));
    await settle();
    expect(el.querySelectorAll('[data-testid="expense-row"]')).toHaveLength(1);
  });

  it('permite fijar tasas propias del viaje (D-48) y otras monedas (ADR-024)', async () => {
    const { fixture, settle } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-testid="balance-rates-btn"]') as HTMLButtonElement).click();
    await settle();

    const usdInput = document.querySelector('#rate-usd') as HTMLInputElement;
    usdInput.value = '1.25';
    usdInput.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="rates-toggle-more"]') as HTMLButtonElement).click();
    await settle();

    const jpyInput = document.querySelector('#rate-jpy') as HTMLInputElement;
    jpyInput.value = '170';
    jpyInput.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="rates-submit"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="balance-subtitle"]')?.textContent).toContain('trip-1');

    // Al reabrir, JPY sigue visible como moneda principal al tener tasa personalizada.
    (el.querySelector('[data-testid="balance-rates-btn"]') as HTMLButtonElement).click();
    await settle();
    expect((document.querySelector('#rate-jpy') as HTMLInputElement)?.value).toBe('170');
  });

  it('si otra persona cambió las tasas, enseña las suyas: un segundo «Guardar» no las pisa', async () => {
    const { fixture, settle, ratesRepo } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-testid="balance-rates-btn"]') as HTMLButtonElement).click();
    await settle();
    const now = '2026-11-29T10:00:00.000Z' as Instant;
    await ratesRepo.save({
      tripId: TRIP_1,
      rates: { USD: '15/10' },
      meta: { createdAt: now, updatedAt: now, version: 1 },
    });
    const submit = async (cop: string) => {
      const field = document.querySelector('#rate-cop') as HTMLInputElement;
      field.value = cop;
      field.dispatchEvent(new Event('input'));
      await settle();
      (document.querySelector('[data-testid="rates-submit"]') as HTMLButtonElement).click();
      await settle();
    };
    await submit('5000');
    expect(document.querySelector('#rates-form [role="alert"]')?.textContent).toContain(
      'recargado',
    );
    expect((document.querySelector('#rate-usd') as HTMLInputElement).value).toBe('1.5');
    await submit('5000');
    const saved = await ratesRepo.get(TRIP_1);
    expect(tripRateTable('x', saved!.rates)!.rates).toMatchObject({
      USD: { numerator: 15n, denominator: 10n },
      COP: { numerator: 5000n, denominator: 1n },
    });
  });

  it('integra Fondo común (P27/M06) y Grupos (P28) en Balance actualizando el KPI', async () => {
    const { fixture, settle } = await renderBalance();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-tab="summary"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="bal-kpi-fund"]')?.textContent).toContain('0,00');

    (el.querySelector('[data-tab="fund"]') as HTMLButtonElement).click();
    await settle();

    (el.querySelector('[data-testid="fund-contribute-btn"]') as HTMLButtonElement).click();
    await settle();
    const amt = document.querySelector('#fund-contrib-amount') as HTMLInputElement;
    amt.value = '80';
    amt.dispatchEvent(new Event('input'));
    await settle();
    (document.querySelector('[data-testid="fund-contrib-submit"]') as HTMLButtonElement).click();
    await settle();

    (el.querySelector('[data-tab="summary"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="bal-kpi-fund"]')?.textContent).toContain('80,00');

    (el.querySelector('[data-tab="subgroups"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="balance-group-card"]')?.textContent).toContain(
      'Pareja Norte',
    );
  });

  it('muestra Borrador provisional con ~ en importes, Cuota est. y aprueba desde Aprobación antes de reservar', async () => {
    const { fixture, settle } = await renderBalance(false);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="balance-provisional-badge"]')?.textContent).toContain(
      'Borrador provisional',
    );
    expect(el.querySelector('[data-testid="balance-subtitle"]')?.textContent).toContain(
      'Simulado sobre Ruta Norte',
    );

    (el.querySelector('[data-tab="summary"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="bal-kpi-actual"]')?.textContent).toContain('~');

    (el.querySelector('[data-tab="settle"]') as HTMLButtonElement).click();
    await settle();
    expect(el.textContent).toContain('Cuota est.');

    // D-70: en borrador Balance solo simula; no se registran pagos, aportes ni liquidaciones.
    const payBtn = () => el.querySelector('[data-testid="balance-register-payment-btn"]');
    expect(payBtn()?.hasAttribute('disabled')).toBe(true);
    (el.querySelector('[data-tab="fund"]') as HTMLButtonElement).click();
    await settle();
    // (El botón de reintegro del déficit solo aparece si hay déficit; también lleva `locked()`.)
    for (const id of ['fund-contribute-btn', 'fund-toggle-close-btn']) {
      expect(el.querySelector(`[data-testid="${id}"]`)?.hasAttribute('disabled'), id).toBe(true);
    }
    (el.querySelector('[data-tab="settle"]') as HTMLButtonElement).click();
    await settle();

    (el.querySelector('[data-testid="balance-approve-route-btn"]') as HTMLButtonElement).click();
    await settle();
    expect(document.querySelector('[data-testid="approval-gate-modal"]')).not.toBeNull();
    (document.querySelector('[data-testid="gate-modal-approve-btn"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="balance-provisional-badge"]')).toBeNull();
    expect(el.querySelector('[data-testid="balance-provisional-notice"]')).toBeNull();
    expect(payBtn()?.hasAttribute('disabled')).toBe(false);
    expect(el.querySelector('[data-testid="balance-subtitle"]')?.textContent).not.toContain(
      'Simulado sobre',
    );
    expect(el.querySelector('[data-testid="balance-approval-toast"]')?.textContent).toContain(
      'Ruta aprobada · Datos sincronizados en Agenda y Balance',
    );
  });

  it('en borrador no se elimina ningún pago (D-70)', async () => {
    const { fixture } = await renderBalance(false);
    const store = fixture.debugElement.injector.get(BalanceStore);
    expect(store.routeApproved()).toBe(false);
    expect(await store.deletePayment('payment-inexistente' as PaymentId)).toBe(
      DRAFT_LOCKED_MESSAGE,
    );
  });
});
