import type { Currency } from '@/shared/kernel/domain/currency';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { RecordingActivityLog } from '@/shared/kernel/testing/recording-activity-log';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { editingRoute } from '../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { ResetCustomRates, SetCustomRate } from './budget.use-cases';
import { PlanEditor } from './plan-editor';
import { CreateRoute, RenameRoute } from './route.use-cases';
import { RemoveRouteStop, SetStopNights, SetStopTransport } from './route-stop.use-cases';
import { ClearMap } from './toggle-country.use-case';

function setup() {
  const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
  const log = new RecordingActivityLog();
  const clock = new FixedClock();
  const ids = new SequentialIdGenerator();
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[planTripId(1), 'EUR' as Currency]])),
    ids,
    clock,
    log,
  );
  return { plans, log, editor, ids, clock, tripId: planTripId(1) };
}

describe('Bitácora del Planificador (RN-10)', () => {
  it('anota paradas, transporte, noches, tarifas, rutas y «Limpiar todo el mapa» como el legacy', async () => {
    const { editor, ids, clock, log, tripId, plans } = setup();
    await new SetStopTransport(editor).execute({ tripId, stopId: stopId(11), mode: 'train' });
    await new SetStopNights(editor).execute({ tripId, stopId: stopId(11), nights: 3 });
    await new SetCustomRate(editor).execute({
      tripId,
      stopId: stopId(11),
      kind: 'lodging',
      rate: { amountMinor: 6000, currency: 'EUR' },
    });
    await new ResetCustomRates(editor).execute({ tripId });
    await new RemoveRouteStop(editor).execute({ tripId, stopId: stopId(12) });
    await new CreateRoute(editor, ids, clock).execute({ tripId, mode: 'empty' });
    const created = editingRoute((await plans.get(tripId))!);
    await new RenameRoute(editor).execute({ tripId, routeId: created.id, name: 'Plan B' });
    await new ClearMap(editor).execute({ tripId });

    expect(log.texts(tripId)).toEqual([
      'Transporte hacia Kioto cambiado a Tren',
      'Noches en Kioto ajustadas a 3',
      'Hospedaje en Kioto ajustado a 60,00\u00a0€/noche',
      'Tarifas automáticas del presupuesto restablecidas',
      'Se eliminó la parada: Seúl',
      'Nueva ruta vacía: Ruta 2',
      'Ruta renombrada: Ruta 2 → Plan B',
      'Mapa y paradas de la ruta en edición restablecidos',
    ]);
  });

  it('un cambio que falla no se anota', async () => {
    const { editor, log, tripId } = setup();
    const result = await new RemoveRouteStop(editor).execute({ tripId, stopId: stopId(99) });
    expect(result.ok).toBe(false);
    expect(log.entries).toEqual([]);
  });

  it('si la bitácora falla, el cambio sigue guardado', async () => {
    const { editor, log, tripId, plans } = setup();
    log.failing = true;
    const result = await new SetStopNights(editor).execute({
      tripId,
      stopId: stopId(11),
      nights: 5,
    });
    expect(result.ok).toBe(true);
    expect(editingRoute((await plans.get(tripId))!).stops[1]!.nights).toBe(5);
  });
});
