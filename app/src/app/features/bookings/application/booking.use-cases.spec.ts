import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { isUuid } from '@/shared/kernel/domain/id';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { BookingsWorkspace } from './bookings-workspace';
import { CreateBookingExpense } from './create-booking-expense.use-case';
import { bookingStats } from '../domain/booking-progress';
import type { BookingItemInput } from '../domain/booking-item';

const syntheticPng = () =>
  new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])], {
    type: 'image/png',
  });

const syntheticPdf = () => new Blob(['%PDF-1.7\n%%EOF\n'], { type: 'application/pdf' });
import {
  ANA,
  BEA,
  CAR,
  STOP_A,
  STOP_B,
  TRIP,
  bookingsHarness,
  eurMoney,
  member,
  sampleLegacyPayload,
  sampleTrip,
} from '../testing/booking-fixtures';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from './booking.use-cases';
import {
  GetBookingsOverviewQuery,
  WorkspaceBookingSummariesQuery,
  WorkspaceCopyTripBookings,
  WorkspaceHasMemberBookingsQuery,
  WorkspaceInvalidateRouteApproval,
  WorkspaceScheduleBookingItemsQuery,
  RepositoryRemoveTripBookings,
} from './bookings.queries';
import { legacyBookingItemId } from './legacy-booking-import';

const manual = (patch: Partial<BookingItemInput> = {}): BookingItemInput => ({
  category: 'activities',
  title: 'Museo',
  status: 'reserved',
  cost: eurMoney(30),
  payer: { kind: 'member', memberId: ANA },
  participants: { mode: 'manual', ids: [ANA, BEA] },
  startDate: null,
  endDate: null,
  location: 'Ciudad A',
  code: '',
  url: '',
  notes: '',
  ...patch,
});

function useCases(h = bookingsHarness()) {
  return {
    ...h,
    approve: new ApproveBookingGate(h.workspace, h.routes, h.trips, h.ids, h.clock),
    reopen: new ReopenBookingGate(h.workspace),
    check: new SetGateCheck(h.workspace),
    checklist: new UpdateChecklist(h.workspace, h.ids),
    sync: new SyncRouteBookings(h.workspace, h.routes, h.trips, h.ids, h.clock),
    save: new SaveBookingItem(h.workspace, h.trips, h.ids, h.clock),
    cycle: new CycleBookingStatus(h.workspace, null, { trips: h.trips, routes: h.routes }),
    remove: new DeleteBookingItem(h.workspace),
    overview: new GetBookingsOverviewQuery(h.workspace, h.routes, h.trips),
    summaries: new WorkspaceBookingSummariesQuery(h.workspace),
    invalidate: new WorkspaceInvalidateRouteApproval(h.workspace),
  };
}

describe('Casos de uso de Reservas', () => {
  it('sin nada guardado: puerta nueva sin escribir, 4 tareas y la ruta para pintar', async () => {
    const u = useCases();
    const view = await u.overview.execute(TRIP);
    expect(view.state.stored).toBe(false);
    expect(view.state.gate.checklist).toHaveLength(4);
    expect(view.headcount).toBe(2);
    expect(u.trips.calls.at(-1)).toEqual([STOP_A, STOP_B]);
    expect(u.gates.store.size).toBe(0);
  });

  it('aprobar sin fechas definidas devuelve BOOKING_DATES_REQUIRED y no abre la puerta', async () => {
    const h = bookingsHarness({
      trip: { ...sampleTrip(), startDate: null, endDate: null },
    });
    const u = useCases(h);
    const result = await u.approve.execute({ tripId: TRIP });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('BOOKING_DATES_REQUIRED');
    expect((await u.gates.get(TRIP))?.approved ?? false).toBe(false);
  });

  it('D-42 + RN-39: aprobar sin 3/3 marca los tres y genera desde la ruta', async () => {
    const u = useCases();
    await u.check.execute({ tripId: TRIP, check: 'budgetApproved', value: true });
    const added = await u.approve.execute({ tripId: TRIP });
    expect(added).toEqual({ ok: true, value: 3 });
    const gate = await u.gates.get(TRIP);
    expect(gate).toMatchObject({
      approved: true,
      routeApproved: true,
      budgetApproved: true,
      membersConfirmed: true,
    });
    expect(gate?.meta.version).toBe(3);
    const items = await u.items.listByTrip(TRIP);
    expect(items.map((i) => [i.category, i.cost.amountMinor, i.participants.ids])).toEqual([
      ['lodging', 18000, [ANA, BEA]],
      ['transport', 6000, [ANA, BEA]],
      ['lodging', 18000, [ANA, BEA]],
    ]);
    expect(u.activity.entries[0]?.text).toBe('Viaje aprobado e iniciada la fase de reservas');
  });

  it('RN-39: volver a aprobar con partidas no genera; RN-46: reabrir no borra', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    await u.reopen.execute({ tripId: TRIP });
    expect((await u.gates.get(TRIP))?.approved ?? false).toBe(false);
    expect(await u.items.listByTrip(TRIP)).toHaveLength(3);
    expect(await u.approve.execute({ tripId: TRIP })).toEqual({ ok: true, value: 0 });
  });

  it('aprobar sin ruta de agenda aprueba igualmente, sin partidas', async () => {
    const u = useCases(bookingsHarness({ plan: null }));
    expect(await u.approve.execute({ tripId: TRIP })).toEqual({ ok: true, value: 0 });
    expect((await u.gates.get(TRIP))?.approved).toBe(true);
  });

  it('RN-40: sincronizar añade solo lo que falta y retira obsoletas pending; D-45 recalcula al confirmarse C', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    const [first] = await u.items.listByTrip(TRIP);
    await u.remove.execute({ tripId: TRIP, itemId: first!.id });
    expect(await u.sync.execute({ tripId: TRIP, addMissing: true })).toEqual({
      ok: true,
      value: { added: 1, recalculated: 0, removed: 0 },
    });
    expect(await u.sync.execute({ tripId: TRIP, addMissing: true })).toEqual({
      ok: true,
      value: { added: 0, recalculated: 0, removed: 0 },
    });
    u.trips.trip = sampleTrip([
      member(ANA, 'confirmed'),
      member(BEA, 'confirmed'),
      member(CAR, 'confirmed'),
    ]);
    const recalculated = await u.sync.execute({ tripId: TRIP, addMissing: false });
    expect(recalculated).toEqual({ ok: true, value: { added: 0, recalculated: 3, removed: 0 } });
    const lodging = (await u.items.listByTrip(TRIP)).find((i) => i.category === 'lodging');
    expect(lodging?.cost).toEqual(eurMoney(270));
    expect(lodging?.participants.ids).toEqual([ANA, BEA, CAR]);

    // La 2.ª parada pasa a Reservado; la 1.ª pasa a 0 noches en la ruta → solo se retira la pending.
    const secondLodging = (await u.items.listByTrip(TRIP)).find(
      (i) => i.category === 'lodging' && i.routeStopRef === STOP_B,
    )!;
    await u.cycle.execute({ tripId: TRIP, itemId: secondLodging.id });
    u.routes.plan = {
      ...u.routes.plan!,
      stops: u.routes.plan!.stops.map((s) => (s.id === STOP_A ? { ...s, nights: 0 } : s)),
    };
    const cleaned = await u.sync.execute({ tripId: TRIP, addMissing: false });
    expect(cleaned).toEqual({ ok: true, value: { added: 0, recalculated: 0, removed: 1 } });
    const remainingLodgings = (await u.items.listByTrip(TRIP)).filter(
      (i) => i.category === 'lodging',
    );
    expect(remainingLodgings.map((i) => i.routeStopRef)).toEqual([STOP_B]);
  });

  it('D-16: un gasto real sin reparto guardado se puede editar aunque haya una baja', async () => {
    const h = bookingsHarness({
      trip: sampleTrip([
        member(ANA, 'confirmed'),
        member(BEA, 'confirmed'),
        member(CAR, 'inactive'),
      ]),
    });
    const u = useCases(h);
    const item = {
      category: 'activities' as const,
      title: 'Museo',
      status: 'reserved' as const,
      cost: eurMoney(30),
      payer: { kind: 'member' as const, memberId: ANA },
      participants: { mode: 'auto' as const, ids: [] },
      startDate: null,
      endDate: null,
      location: '',
      code: '',
      url: '',
      notes: '',
    };
    const created = await u.save.execute({ tripId: TRIP, itemId: null, item });
    if (!created.ok) throw new Error(created.error.code);
    // Como llega una partida importada del legacy: real y sin participantes.
    await h.items.save({
      ...created.value,
      participants: { mode: 'auto', ids: [] },
      meta: { ...created.value.meta, version: created.value.meta.version + 1 },
    });
    const edited = await u.save.execute({
      tripId: TRIP,
      itemId: created.value.id,
      expectedVersion: created.value.meta.version + 1,
      item: { ...item, title: 'Museo 2', participants: { mode: 'auto', ids: [ANA, BEA, CAR] } },
    });
    expect(edited.ok).toBe(true);
  });

  it('RN-43 y D-16: alta manual reservada; no admite a una baja como pagador nuevo', async () => {
    const u = useCases(
      bookingsHarness({ trip: sampleTrip([member(ANA, 'confirmed'), member(BEA, 'inactive')]) }),
    );
    const saved = await u.save.execute({
      tripId: TRIP,
      itemId: null,
      item: manual({ participants: { mode: 'manual', ids: [ANA] } }),
    });
    expect(saved.ok && saved.value.status).toBe('reserved');
    const inactivePayer = await u.save.execute({
      tripId: TRIP,
      itemId: null,
      item: manual({
        payer: { kind: 'member', memberId: BEA },
        participants: { mode: 'manual', ids: [ANA] },
      }),
    });
    expect(inactivePayer.ok ? null : inactivePayer.error.code).toBe('BOOKING_PAYER_INACTIVE');
    const inactiveParticipant = await u.save.execute({
      tripId: TRIP,
      itemId: null,
      item: manual(),
    });
    expect(inactiveParticipant.ok ? null : inactiveParticipant.error.code).toBe(
      'BOOKING_PARTICIPANT_INACTIVE',
    );
    const unsafe = await u.save.execute({
      tripId: TRIP,
      itemId: null,
      item: manual({ url: 'javascript:x', participants: { mode: 'manual', ids: [ANA] } }),
    });
    expect(unsafe.ok ? null : unsafe.error.code).toBe('BOOKING_URL_UNSAFE');
  });

  it('editar, ciclar estado y borrar; D-45 marca la editada a mano', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    const [lodging] = await u.items.listByTrip(TRIP);
    const edited = await u.save.execute({
      tripId: TRIP,
      itemId: lodging!.id,
      expectedVersion: lodging!.meta.version,
      item: {
        ...manual(),
        category: 'lodging',
        status: 'pending',
        cost: eurMoney(150),
        participants: lodging!.participants,
      },
    });
    expect(edited.ok && edited.value.manuallyEdited).toBe(true);
    const cycled = await u.cycle.execute({ tripId: TRIP, itemId: lodging!.id });
    expect(cycled.ok && cycled.value.status).toBe('reserved');
    expect(await u.remove.execute({ tripId: TRIP, itemId: lodging!.id })).toEqual({
      ok: true,
      value: 'Museo',
    });
    const missing = await u.cycle.execute({ tripId: TRIP, itemId: lodging!.id });
    expect(missing.ok ? null : missing.error.code).toBe('BOOKING_ITEM_NOT_FOUND');
  });

  it('checklist: añadir, marcar y quitar', async () => {
    const u = useCases();
    await u.checklist.execute({ tripId: TRIP, command: { kind: 'add', text: 'Reservar parking' } });
    await u.checklist.execute({ tripId: TRIP, command: { kind: 'toggle', taskId: 'chk_1' } });
    await u.checklist.execute({ tripId: TRIP, command: { kind: 'remove', taskId: 'chk_2' } });
    const gate = await u.gates.get(TRIP);
    expect(gate?.checklist.map((t) => [t.text.slice(0, 8), t.done])).toEqual([
      ['Verifica', true],
      ['Activar ', false],
      ['Confirma', false],
      ['Reservar', false],
    ]);
  });

  it('D-43: AgendaRouteChanged quita solo routeApproved y conserva las partidas', async () => {
    const u = useCases();
    await u.invalidate.execute({ tripId: TRIP, routeId: 'r' as never });
    expect(u.gates.store.size).toBe(0);
    await u.approve.execute({ tripId: TRIP });
    await u.invalidate.execute({ tripId: TRIP, routeId: 'r' as never });
    expect(await u.gates.get(TRIP)).toMatchObject({ approved: true, routeApproved: false });
    expect(await u.items.listByTrip(TRIP)).toHaveLength(3);
  });

  it('D-43: si no se puede guardar, lanza (planning tampoco guarda)', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    u.gates.failWrites = true;
    await expect(u.invalidate.execute({ tripId: TRIP, routeId: 'r' as never })).rejects.toThrow(
      'BOOKINGS_NOT_PERSISTED',
    );
  });

  it('BookingSummary: puerta y recuento de partidas', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    expect(await u.summaries.execute([TRIP])).toEqual([
      { tripId: TRIP, approved: true, routeApproved: true, items: 3, pendingItems: 3 },
    ]);
  });
});

describe('Payload legacy de reservas (ADR-005, B1)', () => {
  it('se lee convertido sin escribir; el primer comando lo consume con su traza', async () => {
    const u = useCases(bookingsHarness({ legacy: sampleLegacyPayload() }));
    const view = await u.overview.execute(TRIP);
    expect(view.state).toMatchObject({ stored: false, fromLegacy: true });
    expect(u.gates.store.size).toBe(0);
    const [hotel, museum] = view.state.items;
    expect(hotel).toMatchObject({
      id: legacyBookingItemId(TRIP, 'bki_1'),
      legacyId: 'bki_1',
      status: 'paid',
      cost: { amountMinor: 18000, currency: 'EUR' },
      payer: { kind: 'member', memberId: ANA },
      participants: { mode: 'auto', ids: [ANA, BEA] },
      sourceKey: `lodging_${STOP_A}`,
      routeStopRef: STOP_A,
      url: null,
      source: null,
      startDate: '2026-12-01',
    });
    expect(museum).toMatchObject({
      category: 'activities',
      status: 'pending',
      payer: { kind: 'fund' },
      participants: { mode: 'manual', ids: [BEA] },
      cost: { amountMinor: 2000, currency: 'USD' },
      url: 'https://example.test/museo',
    });
    expect(isUuid(hotel!.id)).toBe(true);

    await u.cycle.execute({ tripId: TRIP, itemId: museum!.id });
    const gate = await u.gates.get(TRIP);
    expect(gate?.legacyImport).toMatchObject({ sourceKey: 'localStorage#booking-v1', items: 2 });
    expect(gate?.checklist).toEqual([
      { id: 'chk_1', text: 'Contratar seguro médico de viaje', done: true },
    ]);
    expect((await u.items.listByTrip(TRIP)).map((i) => [i.id, i.status])).toEqual([
      [hotel!.id, 'paid'],
      [museum!.id, 'reserved'],
    ]);
    // Idempotente: ya hay puerta, no se vuelve a consumir.
    const again = await u.overview.execute(TRIP);
    expect(again.state).toMatchObject({ stored: true, fromLegacy: false });
    expect(again.state.items).toHaveLength(2);
  });

  it('agenda y trips ven las partidas legacy con el mismo id antes de consumirlas', async () => {
    const h = bookingsHarness({ legacy: sampleLegacyPayload() });
    const schedule = await new WorkspaceScheduleBookingItemsQuery(h.workspace).execute(TRIP);
    expect(schedule.map((s) => [s.id, s.legacyId])).toEqual([
      [legacyBookingItemId(TRIP, 'bki_1'), 'bki_1'],
      [legacyBookingItemId(TRIP, 'bki_2'), 'bki_2'],
    ]);
    expect(schedule[0]).not.toHaveProperty('code');
    const refs = new WorkspaceHasMemberBookingsQuery(h.workspace);
    expect(await refs.execute(TRIP, BEA)).toBe(true);
    expect(await refs.execute(TRIP, CAR)).toBe(false);
  });
});

describe('Cascadas por viaje', () => {
  it('copia con ids nuevos y paradas e integrantes remapeados; borrar es idempotente', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    await u.save.execute({
      tripId: TRIP,
      itemId: null,
      item: manual({
        payer: { kind: 'member', memberId: ANA },
        participants: { mode: 'manual', ids: [ANA, BEA] },
      }),
    });
    const to = '00000000-0000-4000-8000-000000000777' as TripId;
    const newA = '00000000-0000-4000-8000-000000000301' as StopId;
    const newB = '00000000-0000-4000-8000-000000000302' as StopId;
    const newAna = '00000000-0000-4000-8000-000000000401' as MemberId;
    const newBea = '00000000-0000-4000-8000-000000000402' as MemberId;
    const memberMap = new Map([
      [ANA, newAna],
      [BEA, newBea],
    ]);
    const copy = new WorkspaceCopyTripBookings(u.workspace, u.gates, u.items, u.ids);
    const map = await copy.execute(
      TRIP,
      to,
      new Map([
        [STOP_A, newA],
        [STOP_B, newB],
      ]),
      memberMap,
      '2026-11-29T10:00:00.000Z' as Instant,
    );
    expect(map.size).toBe(4);
    const copied = await u.items.listByTrip(to);
    const generated = copied.filter((i) => i.source !== null);
    const manualCopy = copied.find((i) => i.title === 'Museo')!;
    expect(generated.map((i) => i.routeStopRef)).toEqual([newA, newB, newB]);
    expect(generated[1]?.sourceKey).toBe(`transport_${newA}_${newB}`);
    expect(generated[1]?.source).toMatchObject({ stopRef: newB, fromStopRef: newA });
    expect(generated[0]?.participants.ids).toEqual([newAna, newBea]);
    expect(manualCopy.payer).toEqual({ kind: 'member', memberId: newAna });
    expect(manualCopy.participants).toEqual({ mode: 'manual', ids: [newAna, newBea] });
    expect(
      [...map.values()].every((id) => copied.some((i) => i.id === (id as BookingItemId))),
    ).toBe(true);
    expect((await u.gates.get(to))?.approved).toBe(true);

    const remove = new RepositoryRemoveTripBookings(u.gates, u.items);
    await remove.execute(to);
    await remove.execute(to);
    expect(await u.items.listByTrip(to)).toEqual([]);
    expect(await u.gates.get(to)).toBeNull();
    expect(await u.items.listByTrip(TRIP)).toHaveLength(4);
  });
});

describe('Gasto rápido desde Balance y comprobantes en partidas (ADR-017, C3)', () => {
  function setupWithFiles() {
    const h = bookingsHarness();
    const files = new InMemoryFileStorage();
    const workspace = new BookingsWorkspace(
      h.gates,
      h.items,
      h.legacy,
      h.tx,
      h.clock,
      h.activity,
      files,
    );
    const save = new SaveBookingItem(workspace, h.trips, h.ids, h.clock);
    const remove = new DeleteBookingItem(workspace);
    const createExpense = new CreateBookingExpense(save);
    const copy = new WorkspaceCopyTripBookings(workspace, h.gates, h.items, h.ids, files);
    return { ...h, files, workspace, save, remove, createExpense, copy };
  }

  it('crea gasto real en borrador con comprobante y reparto manual fijo; rechaza inválidos', async () => {
    const u = setupWithFiles();
    const png = syntheticPng();

    const zero = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Café',
      amount: eurMoney(0),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA],
      date: null,
      notes: '',
      receipt: null,
    });
    expect(zero.ok).toBe(false);
    if (!zero.ok) expect(zero.error.code).toBe('BOOKING_AMOUNT_NOT_POSITIVE');

    const noPeople = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Café',
      amount: eurMoney(5),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [],
      date: null,
      notes: '',
      receipt: null,
    });
    expect(noPeople.ok).toBe(false);
    if (!noPeople.ok) expect(noPeople.error.code).toBe('BOOKING_PARTICIPANTS_REQUIRED');

    const fake = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Cena',
      amount: eurMoney(60),
      payer: { kind: 'fund' },
      participantIds: [ANA, BEA],
      date: null,
      notes: '',
      receipt: { file: new Blob(['no soy png'], { type: 'image/png' }), name: 'falso.png' },
    });
    expect(fake.ok).toBe(false);
    if (!fake.ok) expect(fake.error.code).toBe('FILE_MIME_NOT_ALLOWED');
    expect(u.files.files.size).toBe(0);

    const tooBig = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Cena',
      amount: eurMoney(60),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA],
      date: null,
      notes: '',
      receipt: {
        file: new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'application/pdf' }),
        name: 'grande.pdf',
      },
    });
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.error.code).toBe('FILE_TOO_LARGE');

    // Aún en borrador (gate.approved = false) permite registrar gasto real con comprobante.
    expect((await u.gates.get(TRIP))?.approved ?? false).toBe(false);
    const created = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Cena tapas',
      amount: eurMoney(60),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA, BEA],
      date: '2026-12-02' as LocalDate,
      notes: 'Centro',
      receipt: { file: png, name: 'ticket.png' },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.status).toBe('reserved');
    expect(created.value.participants).toEqual({ mode: 'manual', ids: [ANA, BEA] });
    expect(created.value.receipt?.mimeType).toBe('image/png');
    expect(created.value.receiptName).toBe('ticket.png');
    expect(u.files.files.size).toBe(1);
    expect(await u.files.get(created.value.receipt!.fileId)).not.toBeNull();
  });

  it('limpia comprobantes al reemplazar/quitar/borrar y los clona al duplicar viaje', async () => {
    const u = setupWithFiles();
    const first = await u.createExpense.execute({
      tripId: TRIP,
      category: 'other',
      title: 'Farmacia',
      amount: eurMoney(15),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA],
      date: null,
      notes: '',
      receipt: { file: syntheticPng(), name: 'uno.png' },
    });
    if (!first.ok) throw new Error(first.error.code);
    const firstFileId = first.value.receipt!.fileId;

    // Reemplazar comprobante por PDF borra el PNG anterior.
    const replaced = await u.save.execute({
      tripId: TRIP,
      itemId: first.value.id,
      expectedVersion: first.value.meta.version,
      item: manual({ title: 'Farmacia', category: 'other', cost: eurMoney(15) }),
      receipt: { file: syntheticPdf(), name: 'dos.pdf' },
    });
    if (!replaced.ok) throw new Error(replaced.error.code);
    const secondFileId = replaced.value.receipt!.fileId;
    expect(secondFileId).not.toBe(firstFileId);
    expect(await u.files.get(firstFileId)).toBeNull();
    expect(await u.files.get(secondFileId)).not.toBeNull();

    // Duplicar viaje copia el comprobante con un FileId distinto.
    const copyTrip = '00000000-0000-4000-8000-000000000888' as TripId;
    await u.copy.execute(
      TRIP,
      copyTrip,
      new Map(),
      new Map([[ANA, ANA]]),
      '2026-11-29T10:00:00.000Z' as Instant,
    );
    const copiedItem = (await u.items.listByTrip(copyTrip))[0]!;
    expect(copiedItem.receipt?.fileId).toBeTruthy();
    expect(copiedItem.receipt!.fileId).not.toBe(secondFileId);
    expect(u.files.files.get(copiedItem.receipt!.fileId)?.tripId).toBe(copyTrip);

    // Quitar comprobante desde SaveBookingItem borra el blob actual sin tocar la copia.
    const cleared = await u.save.execute({
      tripId: TRIP,
      itemId: first.value.id,
      expectedVersion: (await u.items.listByTrip(TRIP))[0]!.meta.version,
      item: manual({ title: 'Farmacia', category: 'other', cost: eurMoney(15) }),
      removeReceipt: true,
    });
    if (!cleared.ok) throw new Error(cleared.error.code);
    expect(cleared.value.receipt).toBeNull();
    expect(await u.files.get(secondFileId)).toBeNull();
    expect(await u.files.get(copiedItem.receipt!.fileId)).not.toBeNull();

    // Eliminar partida con comprobante borra también su archivo en FileStorage.
    const removed = await u.remove.execute({ tripId: copyTrip, itemId: copiedItem.id });
    expect(removed.ok).toBe(true);
    expect(await u.files.get(copiedItem.receipt!.fileId)).toBeNull();
  });

  it('guarda, valida, edita y remapea repartos desiguales (por partes y por importes)', async () => {
    const u = setupWithFiles();

    const mismatch = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Cena',
      amount: eurMoney(100),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA, BEA],
      split: {
        kind: 'exact',
        entries: [
          { memberId: ANA, amountMinor: 6000 },
          { memberId: BEA, amountMinor: 3000 },
        ],
      },
      date: null,
      notes: '',
      receipt: null,
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.error.code).toBe('BOOKING_SPLIT_SUM_MISMATCH');

    const created = await u.createExpense.execute({
      tripId: TRIP,
      category: 'food',
      title: 'Cena desigual',
      amount: eurMoney(100),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA, BEA],
      split: {
        kind: 'exact',
        entries: [
          { memberId: ANA, amountMinor: 7000 },
          { memberId: BEA, amountMinor: 3000 },
        ],
      },
      date: null,
      notes: '',
      receipt: null,
    });
    if (!created.ok) throw new Error(created.error.code);
    expect(created.value.split).toEqual({
      kind: 'exact',
      entries: [
        { memberId: ANA, amountMinor: 7000 },
        { memberId: BEA, amountMinor: 3000 },
      ],
    });

    const newAna = '00000000-0000-4000-8000-000000000501' as MemberId;
    const newBea = '00000000-0000-4000-8000-000000000502' as MemberId;
    const copyTrip = '00000000-0000-4000-8000-000000000999' as TripId;
    await u.copy.execute(
      TRIP,
      copyTrip,
      new Map(),
      new Map([
        [ANA, newAna],
        [BEA, newBea],
      ]),
      '2026-11-29T10:00:00.000Z' as Instant,
    );
    const copied = (await u.items.listByTrip(copyTrip))[0]!;
    expect(copied.split).toEqual({
      kind: 'exact',
      entries: [
        { memberId: newAna, amountMinor: 7000 },
        { memberId: newBea, amountMinor: 3000 },
      ],
    });

    // Cambiar de nuevo a igual elimina `split`.
    const backToEqual = await u.save.execute({
      tripId: TRIP,
      itemId: created.value.id,
      expectedVersion: created.value.meta.version,
      item: manual({
        title: 'Cena igual',
        category: 'food',
        cost: eurMoney(100),
        participants: { mode: 'manual', ids: [ANA, BEA] },
      }),
    });
    if (!backToEqual.ok) throw new Error(backToEqual.error.code);
    expect(backToEqual.value.split).toBeUndefined();
  });

  it('crea ingresos/devoluciones, resta en bookingStats, los conserva al copiar y vuelve a gasto al editar', async () => {
    const u = setupWithFiles();

    const expense = await u.createExpense.execute({
      tripId: TRIP,
      category: 'lodging',
      title: 'Hotel',
      amount: eurMoney(200),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA, BEA],
      date: null,
      notes: '',
      receipt: null,
    });
    if (!expense.ok) throw new Error(expense.error.code);

    const refund = await u.createExpense.execute({
      tripId: TRIP,
      category: 'lodging',
      direction: 'income',
      title: 'Devolución fianza',
      amount: eurMoney(50),
      payer: { kind: 'member', memberId: ANA },
      participantIds: [ANA, BEA],
      date: null,
      notes: '',
      receipt: null,
    });
    if (!refund.ok) throw new Error(refund.error.code);
    expect(refund.value.direction).toBe('income');

    const stats = bookingStats(await u.items.listByTrip(TRIP), 'EUR', 2);
    expect(stats.real.amountMinor).toBe(15_000);
    expect(stats.realPerPerson.amountMinor).toBe(7_500);

    const copyTrip = '00000000-0000-4000-8000-000000000998' as TripId;
    await u.copy.execute(
      TRIP,
      copyTrip,
      new Map(),
      new Map([
        [ANA, ANA],
        [BEA, BEA],
      ]),
      '2026-11-29T10:00:00.000Z' as Instant,
    );
    const copiedRefund = (await u.items.listByTrip(copyTrip)).find(
      (i) => i.title === 'Devolución fianza',
    )!;
    expect(copiedRefund.direction).toBe('income');

    const reverted = await u.save.execute({
      tripId: TRIP,
      itemId: refund.value.id,
      expectedVersion: refund.value.meta.version,
      item: manual({
        title: 'Cargo extra',
        category: 'lodging',
        cost: eurMoney(50),
        participants: { mode: 'manual', ids: [ANA, BEA] },
      }),
    });
    if (!reverted.ok) throw new Error(reverted.error.code);
    expect(reverted.value.direction).toBeUndefined();
  });
});
