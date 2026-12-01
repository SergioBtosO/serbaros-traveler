import type { GroupId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import {
  fundExpense,
  fundMember,
  fundUuid,
  InMemoryCommonFundRepository,
  StubExchangeRateProvider,
  StubExpenseSource,
  StubFundTripReader,
  StubLegacyFinancePayloadReader,
} from '../testing/in-memory-fund';
import { WorkspaceFundBalanceSource } from './fund-balance';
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
  WorkspaceCopyTripFund,
  WorkspaceFundBalanceQuery,
  WorkspaceFundMemberReferences,
} from './fund.use-cases';
import type { LegacyFinancePayload } from './legacy-finance-payload-reader';

const tripId = fundUuid(1) as TripId;
const A = fundMember(1, 'Ana');
const B = fundMember(2, 'Bea');
const C = fundMember(3, 'Cris');
const Z = fundMember(4, 'Zoe', 'inactive');
const date = '2026-11-30' as LocalDate;
const eur = (euros: number): Money => ({ amountMinor: Math.round(euros * 100), currency: 'EUR' });

function setup() {
  const funds = new InMemoryCommonFundRepository();
  const trips = new StubFundTripReader();
  const legacy = new StubLegacyFinancePayloadReader();
  const expenses = new StubExpenseSource();
  const rates = new StubExchangeRateProvider();
  const clock = new FixedClock('2026-11-30T10:00:00.000Z');
  const ids = new SequentialIdGenerator();
  const log = new RecordingActivityLog();
  const tx = new ImmediateTransactionRunner();
  trips.trips.set(tripId, { members: [A, B, C, Z], groups: [] });
  const workspace = new FundWorkspace(funds, legacy, tx, clock, log);
  const spending = new FundSpending(expenses);
  return {
    funds,
    trips,
    legacy,
    expenses,
    rates,
    clock,
    ids,
    log,
    workspace,
    spending,
    contribute: new Contribute(workspace, trips, rates, ids),
    remove: new DeleteContribution(workspace),
    setClosed: new SetFundClosed(workspace),
    confirm: new ConfirmContribution(workspace),
    settle: new SettleFundDeficit(workspace, trips, spending, ids, clock),
    overview: new GetFundOverviewQuery(workspace, trips, spending),
    balance: new WorkspaceFundBalanceQuery(workspace),
    references: new WorkspaceFundMemberReferences(workspace),
    copy: new WorkspaceCopyTripFund(funds, ids),
    groups: new GetTripGroupsQuery(trips, legacy),
  };
}

type S = ReturnType<typeof setup>;
async function give(s: S, member: { id: MemberId }, euros: number) {
  const r = await s.contribute.execute({
    tripId,
    memberId: member.id,
    amount: eur(euros),
    date,
    method: 'Transferencia',
    notes: '',
  });
  if (!r.ok) throw new Error(r.error.code);
  return r.value;
}

function legacyPayload(
  overrides: Partial<LegacyFinancePayload['fund']> = {},
): LegacyFinancePayload {
  return {
    tripId,
    payments: [],
    fund: {
      closed: false,
      contributions: [
        {
          id: 'fc_1',
          memberId: 'trv_a',
          amount: 100,
          currency: 'EUR',
          date: '2026-10-01',
          method: 'Efectivo',
          notes: 'Inicial',
        },
        {
          id: 'fc_2',
          memberId: 'trv_borrado',
          amount: 20,
          currency: 'EUR',
          date: '2026-10-01',
          method: '',
          notes: '',
        },
        {
          id: 'fc_3',
          memberId: 'trv_b',
          amount: 54,
          currency: 'USD',
          date: 'raro',
          method: '',
          notes: '',
        },
      ],
      ...overrides,
    },
    subgroups: [],
    idMap: { [A.id]: 'trv_a', [B.id]: 'trv_b' },
  };
}

describe('Contribute (M06, RN-61, D-04, D-16, D-48)', () => {
  it('guarda el aporte con su tasa, crea el fondo y lo anota en la bitácora sin nombres', async () => {
    const s = setup();
    const id = await give(s, A, 100);
    const stored = s.funds.store.get(tripId)!;
    expect(stored.contributions.map((c) => [c.id, c.memberId, c.amountEur.amountMinor])).toEqual([
      [id, A.id, 10000],
    ]);
    expect(stored.contributions[0]!.appliedRate.tableVersion).toBe('legacy-2026-11');
    expect(stored.meta.version).toBe(2);
    expect(s.log.texts(tripId)).toEqual([`Aporte al fondo común: {{m:${A.id}}} (+100,00\u00a0€)`]);
  });

  it('un integrante de baja no hace aportes nuevos (D-16) y uno desconocido tampoco', async () => {
    const s = setup();
    const inactive = await s.contribute.execute({
      tripId,
      memberId: Z.id,
      amount: eur(5),
      date,
      method: 'Efectivo',
      notes: '',
    });
    expect(inactive.ok ? null : inactive.error.code).toBe('FUND_MEMBER_INACTIVE');
    const unknown = await s.contribute.execute({
      tripId,
      memberId: fundUuid(999) as MemberId,
      amount: eur(5),
      date,
      method: 'Efectivo',
      notes: '',
    });
    expect(unknown.ok ? null : unknown.error.code).toBe('FUND_MEMBER_NOT_FOUND');
    expect(s.funds.store.size).toBe(0);
  });

  it('valida el importe en el dominio y traduce los fallos de escritura', async () => {
    const s = setup();
    const zero = await s.contribute.execute({
      tripId,
      memberId: A.id,
      amount: eur(0),
      date,
      method: 'Efectivo',
      notes: '',
    });
    expect(zero.ok ? null : zero.error.code).toBe('CONTRIBUTION_AMOUNT_NOT_POSITIVE');
    s.funds.failWrites = true;
    const failed = await s.contribute.execute({
      tripId,
      memberId: A.id,
      amount: eur(1),
      date,
      method: 'Efectivo',
      notes: '',
    });
    expect(failed.ok ? null : failed.error.code).toBe('FUND_NOT_PERSISTED');
  });

  it('nunca pisa lo guardado por otra pestaña (O2)', async () => {
    const s = setup();
    await give(s, A, 10);
    const stored = s.funds.store.get(tripId)!;
    s.funds.store.set(tripId, { ...stored, meta: { ...stored.meta, version: 9 } });
    const realGet = s.funds.get.bind(s.funds);
    s.funds.get = async (id) => {
      const f = await realGet(id);
      return f ? { ...f, meta: { ...f.meta, version: 3 } } : f;
    };
    const r = await s.contribute.execute({
      tripId,
      memberId: B.id,
      amount: eur(1),
      date,
      method: 'Efectivo',
      notes: '',
    });
    expect(r.ok ? null : r.error.code).toBe('FUND_CHANGED_ELSEWHERE');
  });
});

describe('Fondo legacy (B1, localStorage#finance-fund-v1)', () => {
  it('se lee al vuelo como pagado, sin el aporte huérfano, y el primer comando lo consume', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload({ closed: true }));
    const before = await s.workspace.read(tripId);
    expect(before).toMatchObject({
      stored: false,
      fromLegacy: true,
      orphans: { count: 1, amountEur: { amountMinor: 2000, currency: 'EUR' } },
    });
    expect(before.fund.closed).toBe(true);
    expect(
      before.fund.contributions.map((c) => [c.memberId, c.amountEur.amountMinor, c.status]),
    ).toEqual([
      [A.id, 10000, 'paid'],
      [B.id, 5000, 'paid'],
    ]);
    expect(before.fund.contributions[1]!.date).toBe('2026-11-30');
    // Los ids derivados son estables: borrar uno aún sin consumir funciona.
    const target = before.fund.contributions[0]!.id;
    expect((await s.workspace.read(tripId)).fund.contributions[0]!.id).toBe(target);
    const r = await s.remove.execute({ tripId, contributionId: target });
    expect(r.ok).toBe(true);
    const stored = s.funds.store.get(tripId)!;
    expect(stored.legacyImport).toMatchObject({
      sourceKey: 'localStorage#finance-fund-v1',
      contributions: 2,
    });
    expect(stored.contributions.map((c) => c.memberId)).toEqual([B.id]);
    // El payload no se toca.
    expect(s.legacy.payloads.get(tripId)!.fund.contributions).toHaveLength(3);
    expect((await s.workspace.read(tripId)).fromLegacy).toBe(false);
  });

  it('D-55: los aportes de personas fuera del viaje no se importan y el aviso sigue tras consumir', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload());
    const before = (await s.overview.execute(tripId))!;
    expect(before.legacyOrphans).toEqual({ count: 1, amountEur: eur(20) });
    // 100 € de A + 54 US$ de B (50 €); el huérfano de 20 € no suma.
    expect(before.statement.contributed).toEqual(eur(150));
    await s.setClosed.execute({ tripId, closed: true });
    expect(s.funds.store.get(tripId)!.legacyImport?.orphans).toEqual({
      count: 1,
      amountEur: eur(20),
    });
    const after = (await s.overview.execute(tripId))!;
    expect(after.fromLegacy).toBe(false);
    expect(after.legacyOrphans).toEqual({ count: 1, amountEur: eur(20) });
  });

  it('D-55: sin huérfanos no hay aviso', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, {
      ...legacyPayload(),
      idMap: { [A.id]: 'trv_a', [B.id]: 'trv_b', [C.id]: 'trv_borrado' },
    });
    expect((await s.overview.execute(tripId))!.legacyOrphans).toBeNull();
    await give(s, A, 5);
    expect((await s.overview.execute(tripId))!.legacyOrphans).toBeNull();
  });

  it('un fondo legacy vacío y abierto no cuenta como fondo', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload({ contributions: [] }));
    expect((await s.workspace.read(tripId)).fromLegacy).toBe(false);
  });
});

describe('DeleteContribution, SetFundClosed y ConfirmContribution', () => {
  it('borra un aporte (D-21 lo confirma la UI) y avisa si ya no existe', async () => {
    const s = setup();
    const id = await give(s, A, 10);
    expect((await s.remove.execute({ tripId, contributionId: id })).ok).toBe(true);
    const again = await s.remove.execute({ tripId, contributionId: id });
    expect(again.ok ? null : again.error.code).toBe('CONTRIBUTION_NOT_FOUND');
    expect(s.log.texts(tripId).at(-1)).toBe(
      `Aporte eliminado del fondo común: {{m:${A.id}}} (10,00\u00a0€)`,
    );
  });

  it('cierra y reabre; repetir el mismo estado no escribe ni anota', async () => {
    const s = setup();
    await give(s, A, 10);
    await s.setClosed.execute({ tripId, closed: true });
    expect(s.funds.store.get(tripId)!.closed).toBe(true);
    const version = s.funds.store.get(tripId)!.meta.version;
    await s.setClosed.execute({ tripId, closed: true });
    expect(s.funds.store.get(tripId)!.meta.version).toBe(version);
    await s.setClosed.execute({ tripId, closed: false });
    expect(s.log.texts(tripId).slice(1)).toEqual([
      'Fondo común cerrado y devolución calculada',
      'Fondo común reabierto',
    ]);
  });
});

describe('SettleFundDeficit (D-51) con el caso FON-04', () => {
  async function fon04(s: S) {
    s.expenses.sets.set(tripId, {
      headcount: 3,
      expenses: [fundExpense(1, 130), fundExpense(2, 999, 'planned')],
    });
    await give(s, A, 60);
    await give(s, B, 40);
  }

  it('por defecto deja pendientes 18 y 12, y confirmar uno lo pasa a pagado', async () => {
    const s = setup();
    await fon04(s);
    const r = await s.settle.execute({ tripId, mode: { kind: 'pending-shares' } });
    expect(r.ok && r.value).toBe(2);
    const view = (await s.overview.execute(tripId))!;
    expect(view.statement.balance.amountMinor).toBe(0);
    expect(view.statement.pending.amountMinor).toBe(3000);
    expect(view.deficit).toBe(false);
    const pending = view.contributions.find((c) => c.contribution.status === 'pending')!;
    expect((await s.confirm.execute({ tripId, contributionId: pending.contribution.id })).ok).toBe(
      true,
    );
    expect((await s.overview.execute(tripId))!.statement.pending.amountMinor).toBe(
      3000 - pending.contribution.amountEur.amountMinor,
    );
  });

  it('si consta quién lo adelantó (aunque esté de baja), un aporte pagado suyo por 30', async () => {
    const s = setup();
    await fon04(s);
    const r = await s.settle.execute({ tripId, mode: { kind: 'advanced-by', memberId: Z.id } });
    expect(r.ok).toBe(true);
    const last = s.funds.store.get(tripId)!.contributions.at(-1)!;
    expect([last.memberId, last.amountEur.amountMinor, last.status]).toEqual([Z.id, 3000, 'paid']);
  });

  it('rechaza a quien no está en el viaje y no hace nada sin déficit', async () => {
    const s = setup();
    await give(s, A, 10);
    const unknown = await s.settle.execute({
      tripId,
      mode: { kind: 'advanced-by', memberId: fundUuid(999) as MemberId },
    });
    expect(unknown.ok ? null : unknown.error.code).toBe('FUND_MEMBER_NOT_FOUND');
    const none = await s.settle.execute({ tripId, mode: { kind: 'pending-shares' } });
    expect(none.ok ? null : none.error.code).toBe('FUND_NO_DEFICIT');
  });
});

describe('GetFundOverviewQuery (P27)', () => {
  it('reúne totales, posiciones con %, aportes del más reciente al más antiguo y gastos reales', async () => {
    const s = setup();
    s.expenses.sets.set(tripId, {
      headcount: 3,
      expenses: [fundExpense(1, 120), fundExpense(2, 30), fundExpense(3, 50, 'planned')],
    });
    await give(s, A, 100);
    await give(s, B, 100);
    await give(s, C, 50);
    await s.setClosed.execute({ tripId, closed: true });
    const view = (await s.overview.execute(tripId))!;
    expect(view.statement.spent).toEqual(eur(150));
    expect(view.refundVisible).toBe(true);
    expect(
      view.positions.map((p) => [p.member.name, p.percent, p.refundShare.amountMinor]),
    ).toEqual([
      ['Ana', 40, 4000],
      ['Bea', 40, 4000],
      ['Cris', 20, 2000],
    ]);
    expect(view.contributions.map((c) => c.member.name)).toEqual(['Cris', 'Bea', 'Ana']);
    expect(view.expenses).toHaveLength(2);
    expect(view.contributors.map((m) => m.name)).toEqual(['Ana', 'Bea', 'Cris']);
    expect(view.members).toHaveLength(4);
  });

  it('null si el viaje no existe', async () => {
    const s = setup();
    expect(await s.overview.execute(fundUuid(77) as TripId)).toBeNull();
  });
});

describe('Contratos con saldos y trips', () => {
  it('FundBalanceQuery y WorkspaceFundBalanceSource: aporte imputado de FON-01 y déficit', async () => {
    const s = setup();
    await give(s, A, 100);
    await give(s, B, 100);
    await give(s, C, 50);
    const balance = await s.balance.execute(tripId, eur(150), [A.id, B.id, C.id]);
    expect(balance.tripId).toBe(tripId);
    expect(balance.members.map((p) => p.imputed.amountMinor)).toEqual([6000, 6000, 3000]);

    const source = new WorkspaceFundBalanceSource(s.balance);
    const snap = await source.forTrip(tripId, eur(150), [A.id, B.id, C.id]);
    expect(snap).toMatchObject({
      contributedEur: eur(250),
      spentEur: eur(150),
      availableEur: eur(100),
      unallocatedDeficitEur: eur(0),
      closed: false,
      deficit: false,
    });
    expect(snap.imputed.map((i) => i.amount.amountMinor)).toEqual([6000, 6000, 3000]);

    const deficit = await new WorkspaceFundBalanceSource(
      new WorkspaceFundBalanceQuery(
        new FundWorkspace(
          new InMemoryCommonFundRepository(),
          s.legacy,
          new ImmediateTransactionRunner(),
          s.clock,
        ),
      ),
    ).forTrip(tripId, eur(40), [A.id]);
    expect(deficit.deficit).toBe(true);
    expect(deficit.unallocatedDeficitEur).toEqual(eur(40));
  });

  it('FundMemberReferences (D-16): ve los aportes guardados y los legacy sin consumir', async () => {
    const s = setup();
    expect(await s.references.hasContributions(tripId, A.id)).toBe(false);
    s.legacy.payloads.set(tripId, legacyPayload());
    expect(await s.references.hasContributions(tripId, A.id)).toBe(true);
    expect(await s.references.hasContributions(tripId, C.id)).toBe(false);
  });

  it('CopyTripFund: copia con ids nuevos y no crea nada si el original no tiene fondo', async () => {
    const s = setup();
    const to = fundUuid(2) as TripId;
    const at = '2026-12-01T10:00:00.000Z' as Instant;
    await s.copy.execute(tripId, to, new Map(), at);
    expect(s.funds.store.has(to)).toBe(false);
    const id = await give(s, A, 10);
    await s.copy.execute(tripId, to, new Map(), at);
    const copy = s.funds.store.get(to)!;
    expect(copy.meta).toEqual({ createdAt: at, updatedAt: at, version: 1 });
    expect(copy.contributions).toHaveLength(1);
    expect(copy.contributions[0]!.id).not.toBe(id);
  });

  it('CopyTripFund remapea los aportes a los integrantes de la copia', async () => {
    const s = setup();
    const to = fundUuid(2) as TripId;
    const newA = fundMember(201, 'Ana (Copia)').id;
    const newB = fundMember(202, 'Bea (Copia)').id;
    await give(s, A, 100);
    await give(s, B, 50);
    await s.copy.execute(
      tripId,
      to,
      new Map([
        [A.id, newA],
        [B.id, newB],
      ]),
      '2026-12-01T10:00:00.000Z' as Instant,
    );
    const copied = s.funds.store.get(to)!;
    expect(copied.contributions.map((c) => c.memberId)).toEqual([newA, newB]);
  });

  it('CopyTripFund con el fondo legacy ya consumido: la copia lleva la traza y no reconsume el payload bruto', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload());
    // Consumir el fondo legacy del origen con un comando cualquiera.
    await s.setClosed.execute({ tripId, closed: true });
    const to = fundUuid(2) as TripId;
    // DuplicateTrip (#53) copia siempre el payload bruto del fondo a la copia.
    s.legacy.payloads.set(to, { ...legacyPayload(), tripId: to });
    await s.copy.execute(tripId, to, new Map(), '2026-12-01T10:00:00.000Z' as Instant);
    expect(s.funds.store.get(to)!.legacyImport).toMatchObject({
      sourceKey: 'localStorage#finance-fund-v1',
    });
    const copy = await s.workspace.read(to);
    expect(copy).toMatchObject({ stored: true, fromLegacy: false });
    expect(copy.fund.contributions).toHaveLength(2);
    // Un comando en la copia no añade los aportes del payload bruto.
    await s.setClosed.execute({ tripId: to, closed: false });
    expect(s.funds.store.get(to)!.contributions).toHaveLength(2);
  });

  it('CopyTripFund duplicando dos veces (copia de la copia) no multiplica los aportes', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload());
    await s.setClosed.execute({ tripId, closed: true });
    const first = fundUuid(2) as TripId;
    const second = fundUuid(3) as TripId;
    s.legacy.payloads.set(first, { ...legacyPayload(), tripId: first });
    s.legacy.payloads.set(second, { ...legacyPayload(), tripId: second });
    await s.copy.execute(tripId, first, new Map(), '2026-12-01T10:00:00.000Z' as Instant);
    await s.copy.execute(first, second, new Map(), '2026-12-01T11:00:00.000Z' as Instant);
    const copy = await s.workspace.read(second);
    expect(copy).toMatchObject({ stored: true, fromLegacy: false });
    expect(copy.fund.contributions).toHaveLength(2);
    expect(copy.fund.legacyImport?.sourceKey).toBe('localStorage#finance-fund-v1');
  });

  it('CopyTripFund no copia un fondo legacy sin consumir: lo hace DuplicateTrip con el payload', async () => {
    const s = setup();
    s.legacy.payloads.set(tripId, legacyPayload());
    const to = fundUuid(2) as TripId;
    await s.copy.execute(tripId, to, new Map(), '2026-12-01T10:00:00.000Z' as Instant);
    expect(s.funds.store.has(to)).toBe(false);
    // La copia consume una sola vez el payload bruto que le dejó DuplicateTrip.
    s.legacy.payloads.set(to, { ...legacyPayload(), tripId: to });
    await s.setClosed.execute({ tripId: to, closed: true });
    expect(s.funds.store.get(to)!.contributions).toHaveLength(2);
    await s.setClosed.execute({ tripId: to, closed: false });
    expect(s.funds.store.get(to)!.contributions).toHaveLength(2);
  });
});

describe('GetTripGroupsQuery (P28, solo vista)', () => {
  it('lista los grupos del viaje y los subgrupos legacy sin repetir los que ya están', async () => {
    const s = setup();
    s.trips.trips.set(tripId, {
      members: [A, B, C],
      groups: [
        { id: fundUuid(50) as GroupId, name: 'Pareja', types: ['couple'], memberIds: [A.id, B.id] },
      ],
    });
    s.legacy.payloads.set(tripId, {
      ...legacyPayload(),
      idMap: { [A.id]: 'trv_a', [B.id]: 'trv_b', [C.id]: 'trv_c' },
      subgroups: [
        { id: 'sg_1', name: 'pareja', types: ['Pareja'], memberIds: ['trv_b', 'trv_a'] },
        { id: 'sg_2', name: 'Amigos', types: ['Amigos'], memberIds: ['trv_c', 'trv_x'] },
        { id: 'sg_3', name: 'Nadie', types: [], memberIds: ['trv_x'] },
      ],
    });
    const groups = (await s.groups.execute(tripId))!;
    expect(groups.map((g) => [g.name, g.source, g.members.map((m) => m.name)])).toEqual([
      ['Pareja', 'trip', ['Ana', 'Bea']],
      ['Amigos', 'legacy', ['Cris']],
    ]);
  });

  it('null si el viaje no existe', async () => {
    const s = setup();
    expect(await s.groups.execute(fundUuid(77) as TripId)).toBeNull();
  });
});
