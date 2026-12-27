import type { BookingItemId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import { zeroMoney, type Money } from '@/shared/kernel/domain/money';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { ResetTripExchangeRates, SetTripExchangeRates } from './exchange-rate.use-cases';
import { rateBetween } from '../domain/exchange';
import { GetTripBalanceQuery } from './get-trip-balance.query';
import { DeletePayment, GetPaymentReceipt, RegisterPayment } from './payment.use-cases';
import { PaymentsWorkspace } from './payments-workspace';
import {
  WorkspaceCopyTripFinance,
  WorkspaceGetFinanceSummariesQuery,
  WorkspaceHasMemberFinanceReferencesQuery,
} from './trip-finance.use-cases';
import {
  InMemoryExchangeRateProvider,
  InMemoryExpenseSource,
  InMemoryFinanceTripReader,
  InMemoryLegacyFinancePayloadReader,
  InMemoryPaymentRepository,
  InMemoryPaymentsMigrationLog,
  InMemoryTripExchangeRatesRepository,
  StubFundBalanceSource,
} from '../testing/in-memory-saldos';

const TRIP_1 = '00000000-0000-4000-8000-000000000101' as TripId;
const TRIP_2 = '00000000-0000-4000-8000-000000000102' as TripId;
const ANA = '00000000-0000-4000-8000-000000000201' as MemberId;
const LUIS = '00000000-0000-4000-8000-000000000202' as MemberId;
const ITEM_1 = '00000000-0000-4000-8000-000000000301' as BookingItemId;

const eur = (amountMinor: number): Money => ({ amountMinor, currency: 'EUR' });

function setup() {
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
  const fund = new StubFundBalanceSource();

  trips.trips.set(TRIP_1, {
    tripId: TRIP_1,
    displayCurrency: 'EUR',
    members: [
      { id: ANA, name: 'Ana', status: 'confirmed', color: '#38bdf8' },
      { id: LUIS, name: 'Luis', status: 'confirmed', color: '#f59e0b' },
    ],
  });

  const workspace = new PaymentsWorkspace(paymentsRepo, legacy, migrations, files, ids, tx, clock);
  const balance = new GetTripBalanceQuery(trips, expenses, workspace, rates, fund);
  const registerPayment = new RegisterPayment(
    trips,
    workspace,
    paymentsRepo,
    rates,
    files,
    ids,
    tx,
    clock,
    activity,
  );
  const deletePayment = new DeletePayment(workspace, paymentsRepo, files, tx, activity);
  const getReceipt = new GetPaymentReceipt(files);
  const setRates = new SetTripExchangeRates(trips, ratesRepo, clock, activity);
  const resetRates = new ResetTripExchangeRates(ratesRepo, activity);
  let fundContributions: readonly MemberId[] = [];
  const fundCopied: [TripId, TripId, ReadonlyMap<MemberId, MemberId>][] = [];
  const hasMemberRefs = new WorkspaceHasMemberFinanceReferencesQuery(workspace, {
    hasContributions: async (_t, m) => fundContributions.includes(m),
  });
  const copyFinance = new WorkspaceCopyTripFinance(
    paymentsRepo,
    ratesRepo,
    migrations,
    files,
    ids,
    clock,
    {
      execute: async (from, to, memberIds) => {
        fundCopied.push([from, to, memberIds]);
      },
    },
  );
  const summaries = new WorkspaceGetFinanceSummariesQuery(balance);

  return {
    clock,
    files,
    trips,
    expenses,
    paymentsRepo,
    ratesRepo,
    migrations,
    legacy,
    fund,
    workspace,
    balance,
    registerPayment,
    deletePayment,
    getReceipt,
    setRates,
    resetRates,
    hasMemberRefs,
    copyFinance,
    summaries,
    setFundContributions: (m: readonly MemberId[]) => (fundContributions = m),
    fundCopied,
  };
}

describe('Casos de uso de finance-saldos (TV1-035)', () => {
  it('LIM-03 y RN-60: sin 2 integrantes o con alguien ajeno al viaje no se registra el pago', async () => {
    const s = setup();
    const payment = {
      from: LUIS,
      to: ANA,
      amount: eur(1_000),
      type: 'partial' as const,
      date: '2026-11-30' as LocalDate,
      method: 'Efectivo',
      notes: '',
    };
    const stranger = '00000000-0000-4000-8000-000000000299' as MemberId;
    const unknown = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: { ...payment, to: stranger },
      receipt: null,
    });
    expect(unknown.ok ? null : unknown.error.code).toBe('PAYMENT_UNKNOWN_MEMBER');

    const trip = (await s.trips.read(TRIP_1))!;
    s.trips.trips.set(TRIP_1, { ...trip, members: trip.members.slice(0, 1) });
    const alone = await s.registerPayment.execute({ tripId: TRIP_1, payment, receipt: null });
    expect(alone.ok ? null : alone.error.code).toBe('PAYMENT_NEEDS_TWO_MEMBERS');
    expect((await s.balance.execute(TRIP_1))?.canRegisterPayment).toBe(false);
    expect(await s.paymentsRepo.listByTrip(TRIP_1)).toHaveLength(0);
  });

  it('registra un pago con recibo, lo refleja en Balance, borra con su archivo y anota en bitácora', async () => {
    const s = setup();
    s.expenses.sets.set(TRIP_1, {
      headcount: 2,
      expenses: [
        {
          itemId: ITEM_1,
          title: 'Hotel',
          category: 'lodging',
          amount: eur(10_000),
          appliedRate: rateBetween(LEGACY_2026_11, 'EUR', 'EUR'),
          payer: { kind: 'member', memberId: ANA },
          participants: [ANA, LUIS],
          kind: 'actual',
          legacyId: null,
        },
      ],
    });

    const receiptBlob = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46])], {
      type: 'application/pdf',
    });
    const reg = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: eur(5_000),
        type: 'full',
        date: '2026-11-30' as LocalDate,
        method: 'Transferencia',
        notes: 'Hotel mitad',
      },
      receipt: { file: receiptBlob, name: 'recibo.pdf' },
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    expect(reg.value.receipt).not.toBeNull();
    expect(await s.getReceipt.execute(TRIP_1, reg.value.receipt!.fileId)).not.toBeNull();

    const bal = await s.balance.execute(TRIP_1);
    expect(bal?.settlement.settled).toBe(true);
    expect(bal?.settlement.pending.amountMinor).toBe(0);
    expect(bal?.payments).toHaveLength(1);

    const del = await s.deletePayment.execute(TRIP_1, reg.value.id);
    expect(del.ok).toBe(true);
    expect(await s.getReceipt.execute(TRIP_1, reg.value.receipt!.fileId)).toBeNull();
  });

  it('devuelve errores del módulo común del kernel para recibos (D-27) y cuota', async () => {
    const s = setup();
    const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' });
    const tooLarge = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: eur(1_000),
        type: 'partial',
        date: '2026-11-30' as LocalDate,
        method: 'Bizum / Nequi',
        notes: '',
      },
      receipt: { file: big, name: 'grande.png' },
    });
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.error.code).toBe('FILE_TOO_LARGE');
      expect(tooLarge.error.message).toContain('5 MB');
    }

    // m3 (S06/S07): acepta un PNG válido aunque `file.type` llegue vacío y rechaza texto disfrazado.
    const pngWithoutMime = new Blob(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      { type: '' },
    );
    const okNoMime = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: eur(500),
        type: 'partial',
        date: '2026-11-30' as LocalDate,
        method: 'Efectivo',
        notes: '',
      },
      receipt: { file: pngWithoutMime, name: 'sin-mime.png' },
    });
    expect(okNoMime.ok).toBe(true);
    if (okNoMime.ok) expect(okNoMime.value.receipt?.mimeType).toBe('image/png');

    const fakePng = new Blob([new Uint8Array([0x48, 0x6f, 0x6c, 0x61])], { type: 'image/png' });
    const badMagic = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: eur(500),
        type: 'partial',
        date: '2026-11-30' as LocalDate,
        method: 'Efectivo',
        notes: '',
      },
      receipt: { file: fakePng, name: 'falso.png' },
    });
    expect(badMagic.ok).toBe(false);
    if (!badMagic.ok) expect(badMagic.error.code).toBe('FILE_MIME_NOT_ALLOWED');
  });

  it('pasa memberOrder a FundBalanceSource y soporta aportes pending (D-51) en imputed', async () => {
    const s = setup();
    s.expenses.sets.set(TRIP_1, {
      headcount: 2,
      expenses: [
        {
          itemId: ITEM_1,
          title: 'Tren fondo',
          category: 'transport',
          amount: eur(15_000),
          appliedRate: rateBetween(LEGACY_2026_11, 'EUR', 'EUR'),
          payer: { kind: 'fund' },
          participants: [ANA, LUIS],
          kind: 'actual',
          legacyId: null,
        },
      ],
    });
    // D-51: Ana aportó 100 EUR (paid) + 50 EUR (pending) = 150 EUR; gasto fondo = 150 EUR -> imputed = 150 EUR.
    s.fund.nextSnapshot = (_t, spent, order) => ({
      contributedEur: eur(15_000),
      spentEur: spent,
      availableEur: zeroMoney('EUR'),
      unallocatedDeficitEur: zeroMoney('EUR'),
      closed: false,
      deficit: false,
      imputed: [{ memberId: order[0]!, amount: eur(15_000) }],
    });

    const bal = await s.balance.execute(TRIP_1);
    expect(s.fund.calls[0]?.memberOrder).toEqual([ANA, LUIS]);
    expect(bal?.settlement.balances[0]?.imputedContribution.amountMinor).toBe(15_000);
    // Ana aportó/imputó 150 EUR y su cuota es 75 EUR -> neto +75 EUR; Luis -75 EUR -> suma 0.
    expect(bal?.settlement.balances[0]?.net.amountMinor).toBe(7_500);
    expect(bal?.settlement.balances[1]?.net.amountMinor).toBe(-7_500);
  });

  it('D-48: cambiar las tasas del viaje no altera los pagos ya registrados y restablecer vuelve a legacy-2026-11', async () => {
    const s = setup();
    const first = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: { amountMinor: 10_800, currency: 'USD' },
        type: 'full',
        date: '2026-11-30' as LocalDate,
        method: 'Tarjeta',
        notes: '',
      },
      receipt: null,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const updated = await s.setRates.execute({
      tripId: TRIP_1,
      rates: { USD: '2', COP: '5000', JPY: '170' },
    });
    expect(updated.ok).toBe(true);

    const second = await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: { amountMinor: 10_000, currency: 'USD' },
        type: 'partial',
        date: '2026-11-30' as LocalDate,
        method: 'Tarjeta',
        notes: '',
      },
      receipt: null,
    });
    expect(second.ok).toBe(true);

    const bal = await s.balance.execute(TRIP_1);
    // 108 USD a 1,08 = 100 EUR (inmutable); 100 USD a 2,00 = 50 EUR -> 150 EUR total.
    expect(bal?.paymentsEur.amountMinor).toBe(15_000);

    await s.resetRates.execute(TRIP_1);
    const balAfterReset = await s.balance.execute(TRIP_1);
    expect(balAfterReset?.table.version).toBe('legacy-2026-11');
  });

  it('consume pagos legacy de forma idempotente al leer/borrar y los copia al duplicar', async () => {
    const s = setup();
    s.legacy.payloads.set(TRIP_1, {
      tripId: TRIP_1,
      idMap: { [ANA]: 'trv_ana', [LUIS]: 'trv_luis' },
      fund: { closed: false, contributions: [] },
      subgroups: [],
      payments: [
        {
          id: 'pay_1',
          fromId: 'trv_luis',
          toId: 'trv_ana',
          amount: 40,
          currency: 'EUR',
          type: 'partial',
          date: '2026-11-20',
          method: 'Transferencia',
          notes: 'Adelanto',
          receiptName: '',
          receiptDataUrl: '',
        },
      ],
    });

    expect(await s.hasMemberRefs.execute(TRIP_1, ANA)).toBe(true);
    const [summary] = await s.summaries.execute([TRIP_1]);
    expect(summary?.payments).toBe(1);

    // Al borrar el pago legacy se consume el payload una vez en migrations.
    const payId = (await s.workspace.list(TRIP_1))[0]!.id;
    const del = await s.deletePayment.execute(TRIP_1, payId);
    expect(del.ok).toBe(true);
    expect(await s.migrations.find(TRIP_1)).not.toBeNull();
    expect(await s.workspace.list(TRIP_1)).toHaveLength(0);

    // Al registrar un pago nuevo y duplicar, se copian los pagos guardados y delega el fondo.
    await s.registerPayment.execute({
      tripId: TRIP_1,
      payment: {
        from: LUIS,
        to: ANA,
        amount: eur(2_000),
        type: 'partial',
        date: '2026-11-30' as LocalDate,
        method: 'Transferencia',
        notes: 'V1',
      },
      receipt: null,
    });
    const newAna = '00000000-0000-4000-8000-000000000901' as MemberId;
    const newLuis = '00000000-0000-4000-8000-000000000902' as MemberId;
    const memberMap = new Map([
      [ANA, newAna],
      [LUIS, newLuis],
    ]);
    await s.copyFinance.execute(TRIP_1, TRIP_2, memberMap, '2026-11-30T11:00:00.000Z' as never);
    const copiedPayments = await s.paymentsRepo.listByTrip(TRIP_2);
    expect(copiedPayments).toHaveLength(1);
    expect([copiedPayments[0]!.from, copiedPayments[0]!.to]).toEqual([newLuis, newAna]);
    expect(s.fundCopied).toEqual([[TRIP_1, TRIP_2, memberMap]]);

    // DuplicateTrip copia además el payload legacy en bruto, con ids renovados. Como el origen ya lo
    // había consumido (y su resultado se acaba de copiar), la copia no debe volver a consumirlo.
    const original = (await s.legacy.read(TRIP_1))!;
    s.legacy.payloads.set(TRIP_2, {
      ...original,
      tripId: TRIP_2,
      payments: original.payments.map((p) => ({ ...p, id: 'pay_copia' })),
    });
    expect(await s.migrations.find(TRIP_2)).not.toBeNull();
    expect(await s.workspace.list(TRIP_2)).toHaveLength(1);
  });

  it('al duplicar un viaje con pagos legacy sin consumir, la copia los consumirá por su cuenta', async () => {
    const s = setup();
    await s.copyFinance.execute(TRIP_1, TRIP_2, new Map(), '2026-11-30T11:00:00.000Z' as never);
    expect(await s.migrations.find(TRIP_2)).toBeNull();
  });
});
