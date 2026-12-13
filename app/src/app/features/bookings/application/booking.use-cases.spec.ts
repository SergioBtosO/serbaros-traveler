import type { BookingItemId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { isUuid } from '@/shared/kernel/domain/id';
import type { BookingItemInput } from '../domain/booking-item';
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
import type { Instant } from '@/shared/kernel/domain/time';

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

  it('RN-40: sincronizar añade solo lo que falta; D-45 recalcula al confirmarse C', async () => {
    const u = useCases();
    await u.approve.execute({ tripId: TRIP });
    const [first] = await u.items.listByTrip(TRIP);
    await u.remove.execute({ tripId: TRIP, itemId: first!.id });
    expect(await u.sync.execute({ tripId: TRIP, addMissing: true })).toEqual({
      ok: true,
      value: { added: 1, recalculated: 0 },
    });
    expect(await u.sync.execute({ tripId: TRIP, addMissing: true })).toEqual({
      ok: true,
      value: { added: 0, recalculated: 0 },
    });
    u.trips.trip = sampleTrip([
      member(ANA, 'confirmed'),
      member(BEA, 'confirmed'),
      member(CAR, 'confirmed'),
    ]);
    const recalculated = await u.sync.execute({ tripId: TRIP, addMissing: false });
    expect(recalculated).toEqual({ ok: true, value: { added: 0, recalculated: 3 } });
    const lodging = (await u.items.listByTrip(TRIP)).find((i) => i.category === 'lodging');
    expect(lodging?.cost).toEqual(eurMoney(270));
    expect(lodging?.participants.ids).toEqual([ANA, BEA, CAR]);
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
