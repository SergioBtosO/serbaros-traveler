import type { RouteId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { RecordingEventPublisher } from '@/shared/kernel/testing/recording-event-publisher';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { agendaRoute, editingRoute } from '../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, routeId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { PlanEditor } from './plan-editor';
import { SetLegConnection, SetStopTransport } from './route-stop.use-cases';
import {
  CreateRoute,
  DeleteRoute,
  RenameRoute,
  SelectEditingRoute,
  SetAgendaRoute,
} from './route.use-cases';

function setup() {
  const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
  const ids = new SequentialIdGenerator();
  const editor = new PlanEditor(plans, new StubPlanTripReader(), ids, new FixedClock());
  const tx = new ImmediateTransactionRunner();
  const events = new RecordingEventPublisher();
  return {
    plans,
    tx,
    events,
    tripId: planTripId(1),
    first: routeId(10),
    create: new CreateRoute(editor, ids, new FixedClock()),
    rename: new RenameRoute(editor),
    select: new SelectEditingRoute(editor),
    agenda: new SetAgendaRoute(editor, tx, events),
    remove: new DeleteRoute(editor, tx, events),
    transport: new SetStopTransport(editor),
    connection: new SetLegConnection(editor),
    saved: async () => (await plans.get(planTripId(1)))!,
  };
}

describe('AgendaRouteChanged (ADR-020, D-43)', () => {
  it('SetAgendaRoute publica el evento en la transacción solo si la ruta de agenda cambia', async () => {
    const { create, agenda, tripId, first, events, tx } = setup();
    const created = await create.execute({ tripId, mode: 'empty' });
    const second = created.ok ? created.value.value : (null as never);

    await agenda.execute({ tripId, routeId: first });
    expect(events.published).toEqual([]);

    await agenda.execute({ tripId, routeId: second });
    expect(events.published).toEqual([{ type: 'AgendaRouteChanged', tripId, routeId: second }]);
    expect(tx.runs).toBe(2);
  });

  it('si un suscriptor falla, el comando devuelve error (la transacción se deshace)', async () => {
    const { create, agenda, tripId, events } = setup();
    const created = await create.execute({ tripId, mode: 'empty' });
    const second = created.ok ? created.value.value : (null as never);
    events.subscribe('AgendaRouteChanged', async () => {
      throw new Error('fallo del suscriptor');
    });
    const result = await agenda.execute({ tripId, routeId: second });
    expect(result.ok).toBe(false);
  });

  it('DeleteRoute publica el evento si borra la ruta de agenda', async () => {
    const { create, agenda, remove, tripId, first, events } = setup();
    const created = await create.execute({ tripId, mode: 'empty' });
    const second = created.ok ? created.value.value : (null as never);
    await agenda.execute({ tripId, routeId: second });
    events.published.length = 0;
    await remove.execute({ tripId, routeId: second });
    expect(events.published).toEqual([{ type: 'AgendaRouteChanged', tripId, routeId: first }]);
  });
});

describe('Rutas alternativas (TV1-028)', () => {
  it('crea una ruta vacía o una copia de la ruta en edición, que pasa a editarse; como mucho 3', async () => {
    const { create, tripId, saved, first } = setup();

    const empty = await create.execute({ tripId, mode: 'empty' });
    expect(empty.ok).toBe(true);
    let plan = await saved();
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1', 'Ruta 2']);
    expect(editingRoute(plan).stops).toEqual([]);
    // La ruta de agenda no cambia al crear (C2).
    expect(agendaRoute(plan).id).toBe(first);

    // La copia parte de la ruta en edición, que ahora es «Ruta 2».
    const copy = await create.execute({ tripId, mode: 'copy' });
    expect(copy.ok).toBe(true);
    plan = await saved();
    expect(plan.routes.map((r) => r.name)).toEqual(['Ruta 1', 'Ruta 2', 'Ruta 2 (copia)']);

    const fourth = await create.execute({ tripId, mode: 'empty' });
    expect(!fourth.ok && fourth.error.code).toBe('ROUTE_LIMIT_REACHED');
  });

  it('la copia lleva las paradas con StopId nuevos (C7)', async () => {
    const { create, tripId, saved } = setup();
    await create.execute({ tripId, mode: 'copy' });
    const plan = await saved();
    const [original, copy] = plan.routes;
    expect(copy.stops.map((s) => s.place.name)).toEqual(original.stops.map((s) => s.place.name));
    const originalIds = new Set(original.stops.map((s) => s.id));
    expect(copy.stops.some((s) => originalIds.has(s.id))).toBe(false);
  });

  it('renombra (máx. 40) y rechaza el nombre vacío (RN-23)', async () => {
    const { rename, tripId, first, saved } = setup();
    await rename.execute({ tripId, routeId: first, name: `  ${'x'.repeat(50)}  ` });
    expect((await saved()).routes[0].name).toHaveLength(40);
    const empty = await rename.execute({ tripId, routeId: first, name: '   ' });
    expect(!empty.ok && empty.error.code).toBe('ROUTE_NAME_REQUIRED');
  });

  it('cambia la ruta en edición sin tocar la de agenda, y la de agenda emite AgendaRouteChanged', async () => {
    const { create, select, agenda, tripId, first, saved } = setup();
    const created = await create.execute({ tripId, mode: 'empty' });
    const second = (created.ok ? created.value.value : '') as RouteId;

    await select.execute({ tripId, routeId: first });
    expect((await saved()).editingRouteId).toBe(first);
    expect((await saved()).agendaRouteId).toBe(first);

    const changed = await agenda.execute({ tripId, routeId: second });
    expect(changed.ok && changed.value.value).toMatchObject({ type: 'AgendaRouteChanged' });
    expect((await saved()).agendaRouteId).toBe(second);
    const same = await agenda.execute({ tripId, routeId: second });
    expect(same.ok && same.value.value).toBeNull();
  });

  it('elimina una ruta; si era la de agenda, la agenda pasa a la primera; nunca la única', async () => {
    const { create, agenda, remove, tripId, first, saved } = setup();
    const only = await remove.execute({ tripId, routeId: first });
    expect(!only.ok && only.error.code).toBe('ROUTE_LAST_CANNOT_BE_DELETED');

    const created = await create.execute({ tripId, mode: 'empty' });
    const second = (created.ok ? created.value.value : '') as RouteId;
    await agenda.execute({ tripId, routeId: second });
    const removed = await remove.execute({ tripId, routeId: second });
    expect(removed.ok && removed.value.value).toMatchObject({ type: 'AgendaRouteChanged' });
    const plan = await saved();
    expect(plan.routes.map((r) => r.id)).toEqual([first]);
    expect(plan.agendaRouteId).toBe(first);
    expect(plan.editingRouteId).toBe(first);
  });
});

describe('Tramos de la ruta en edición (TV1-028)', () => {
  it('cambia el transporte del tramo, que vuelve a conectarse (RN-27, RN-37)', async () => {
    const { transport, connection, tripId, saved } = setup();
    await connection.execute({ tripId, stopId: stopId(11), connected: false });
    expect(editingRoute(await saved()).stops[1].connectedFromPrev).toBe(false);
    await transport.execute({ tripId, stopId: stopId(11), mode: 'train' });
    expect(editingRoute(await saved()).stops[1]).toMatchObject({
      transportFromPrev: 'train',
      connectedFromPrev: true,
    });
  });

  it('el destino no tiene tramo que cortar (RN-29)', async () => {
    const { connection, tripId } = setup();
    const result = await connection.execute({ tripId, stopId: stopId(10), connected: false });
    expect(!result.ok && result.error.code).toBe('STOP_HAS_NO_LEG');
  });
});
