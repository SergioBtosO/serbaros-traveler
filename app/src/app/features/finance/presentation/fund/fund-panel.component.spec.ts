import { TestBed } from '@angular/core/testing';
import { Clock } from '@/shared/kernel/application/clock';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { ExpenseSource } from '../../application/expense-source';
import { CommonFundRepository, FundTripReader } from '../../application/fund-ports';
import {
  ConfirmContribution,
  Contribute,
  DeleteContribution,
  FundSpending,
  FundWorkspace,
  GetFundOverviewQuery,
  SetFundClosed,
  SettleFundDeficit,
} from '../../application/fund.use-cases';
import { LegacyFinancePayloadReader } from '../../application/legacy-finance-payload-reader';
import {
  fundExpense,
  fundMember,
  fundUuid,
  InMemoryCommonFundRepository,
  StubExchangeRateProvider,
  StubExpenseSource,
  StubFundTripReader,
  StubLegacyFinancePayloadReader,
} from '../../testing/in-memory-fund';
import { FundPanelComponent } from './fund-panel.component';

const TRIP_1 = fundUuid(1) as TripId;
const ANA = fundMember(10, 'Ana');
const BEA = fundMember(11, 'Bea');

async function renderFund(spentEur = 0, setup?: (legacy: StubLegacyFinancePayloadReader) => void) {
  const clock = new FixedClock('2026-11-30T10:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const tx = new ImmediateTransactionRunner();
  const funds = new InMemoryCommonFundRepository();
  const legacy = new StubLegacyFinancePayloadReader();
  const trips = new StubFundTripReader();
  const expenses = new StubExpenseSource();
  const rates = new StubExchangeRateProvider();

  trips.trips.set(TRIP_1, { members: [ANA, BEA], groups: [] });
  setup?.(legacy);
  if (spentEur > 0) {
    expenses.sets.set(TRIP_1, {
      headcount: 2,
      expenses: [fundExpense(1, spentEur)],
    });
  }

  const workspace = new FundWorkspace(funds, legacy, tx, clock);
  const spending = new FundSpending(expenses);

  await TestBed.configureTestingModule({
    imports: [FundPanelComponent],
    providers: [
      { provide: Clock, useValue: clock },
      { provide: IdGenerator, useValue: ids },
      { provide: TransactionRunner, useValue: tx },
      { provide: CommonFundRepository, useValue: funds },
      { provide: LegacyFinancePayloadReader, useValue: legacy },
      { provide: FundTripReader, useValue: trips },
      { provide: ExpenseSource, useValue: expenses },
      { provide: ExchangeRateProvider, useValue: rates },
      { provide: FundWorkspace, useValue: workspace },
      { provide: FundSpending, useValue: spending },
      {
        provide: GetFundOverviewQuery,
        useValue: new GetFundOverviewQuery(workspace, trips, spending),
      },
      { provide: Contribute, useValue: new Contribute(workspace, trips, rates, ids) },
      { provide: DeleteContribution, useValue: new DeleteContribution(workspace) },
      { provide: SetFundClosed, useValue: new SetFundClosed(workspace) },
      { provide: ConfirmContribution, useValue: new ConfirmContribution(workspace) },
      {
        provide: SettleFundDeficit,
        useValue: new SettleFundDeficit(workspace, trips, spending, ids, clock),
      },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(FundPanelComponent);
  fixture.componentRef.setInput('tripId', TRIP_1);
  const settle = async () => {
    for (let i = 0; i < 8; i++) {
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 0));
      await fixture.whenStable();
    }
  };
  await settle();
  return { fixture, settle };
}

describe('FundPanelComponent (P27, M06, D-51, D-53)', () => {
  afterEach(() =>
    document
      .querySelectorAll('z-dialog-container, .cdk-overlay-container')
      .forEach((n) => n.remove()),
  );

  it('D-55: avisa de los aportes legacy de personas que ya no están en el viaje', async () => {
    const { fixture } = await renderFund(0, (legacy) =>
      legacy.payloads.set(TRIP_1, {
        tripId: TRIP_1,
        payments: [],
        fund: {
          closed: false,
          contributions: [
            {
              id: 'fc_1',
              memberId: 'trv_ana',
              amount: 10,
              currency: 'EUR',
              date: '2026-10-01',
              method: '',
              notes: '',
            },
            {
              id: 'fc_2',
              memberId: 'trv_x',
              amount: 25,
              currency: 'EUR',
              date: '2026-10-01',
              method: '',
              notes: '',
            },
            {
              id: 'fc_3',
              memberId: 'trv_y',
              amount: 5,
              currency: 'EUR',
              date: '2026-10-01',
              method: '',
              notes: '',
            },
          ],
        },
        subgroups: [],
        idMap: { [ANA.id]: 'trv_ana' },
      }),
    );
    const banner = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="fund-legacy-orphans"]',
    );
    // La expresión colapsa también el espacio de no separación de formatAmount.
    expect(banner?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '2 aportes de personas que ya no están en el viaje no se han importado (30,00 €).',
    );
  });

  it('sin aportes legacy huérfanos no hay aviso', async () => {
    const { fixture } = await renderFund(0);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="fund-legacy-orphans"]'),
    ).toBeNull();
  });

  it('aporta al fondo con M06, cierra para calcular devolución y elimina con confirmación D-21', async () => {
    const { fixture, settle } = await renderFund(20);
    const el = fixture.nativeElement as HTMLElement;

    // Aportar 100 EUR.
    (el.querySelector('[data-testid="fund-contribute-btn"]') as HTMLButtonElement).click();
    await settle();

    const amountInput = document.querySelector('#fund-contrib-amount') as HTMLInputElement;
    amountInput.value = '100';
    amountInput.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="fund-contrib-submit"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="fund-available"]')?.textContent).toContain('80,00');
    expect(el.querySelectorAll('[data-testid="fund-contribution-row"]')).toHaveLength(1);

    // Cerrar fondo -> devolución visible (> 0,50 €).
    (el.querySelector('[data-testid="fund-toggle-close-btn"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelector('[data-testid="fund-refund-box"]')?.textContent).toContain('80,00');

    // Eliminar aporte pide confirmación (D-21, RN-63).
    (el.querySelector('[data-testid="fund-delete-contrib-btn"]') as HTMLButtonElement).click();
    await settle();
    (document.querySelector('[data-testid="confirm-dialog-ok"]') as HTMLButtonElement).click();
    await settle();
    expect(el.querySelectorAll('[data-testid="fund-contribution-row"]')).toHaveLength(0);
  });

  it('D-51 / D-53: déficit adelantado por un integrante registra aporte paid «Cubre déficit»', async () => {
    const { fixture, settle } = await renderFund(50);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="fund-deficit-banner"]')?.textContent).toContain(
      '-50,00',
    );
    (el.querySelector('[data-testid="fund-settle-deficit-btn"]') as HTMLButtonElement).click();
    await settle();

    (document.querySelector('[data-testid="fund-deficit-submit"]') as HTMLButtonElement).click();
    await settle();

    expect(el.querySelector('[data-testid="fund-deficit-banner"]')).toBeNull();
    expect(el.querySelector('[data-testid="fund-contribution-origin"]')?.textContent).toContain(
      'Cubre déficit',
    );
  });
});
