import type { Currency } from '@/shared/kernel/domain/currency';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { parseCountryKey, type CountryRef, type PaintStyle } from '../domain/painted-country';
import type { Place } from '../domain/stop';
import { editingRoute } from '../domain/trip-plan';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { PlanEditor } from './plan-editor';
import {
  AddRouteStop,
  MoveRouteStop,
  RemoveRouteStop,
  SetStopNights,
} from './route-stop.use-cases';

const FAVORITE: PaintStyle = { color: '#f43f5e', category: 'favorite' };
const FRANCE: CountryRef = { key: parseCountryKey('250')!, nameEs: 'Francia', nameEn: 'France' };
const place = (name: string, lat: number, lon: number): Place => ({
  name,
  countryKey: null,
  countryNameEs: 'X',
  countryNameEn: 'X',
  point: { lat, lon },
});
const PARIS = { ...place('París', 48.86, 2.35), countryKey: FRANCE.key, countryNameEs: 'Francia' };
const BUSAN = place('Busan', 35.18, 129.08);

function setup(plans = new InMemoryTripPlanRepository([samplePlan(1)])) {
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(new Map([[planTripId(5), 'EUR' as Currency]])),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  return {
    plans,
    add: new AddRouteStop(editor, new SequentialIdGenerator()),
    remove: new RemoveRouteStop(editor),
    move: new MoveRouteStop(editor),
    nights: new SetStopNights(editor),
    stops: async (n = 1) => editingRoute((await plans.get(planTripId(n)))!).stops,
  };
}

describe('Paradas de la ruta en edición (TV1-027)', () => {
  it('AddRouteStop añade al final con 2 noches, sugiere el transporte y pinta el país (RN-27/28/30)', async () => {
    const { add, stops, plans } = setup();
    const tripId = planTripId(1);

    const busan = await add.execute({
      tripId,
      place: BUSAN,
      paint: FAVORITE,
      autoPaintCountry: null,
    });
    expect(busan.ok && busan.value.value).toMatchObject({
      position: 4,
      visit: 1,
      paintedCountry: false,
    });
    const last = (await stops()).at(-1)!;
    expect(last).toMatchObject({ nights: 2, transportFromPrev: 'train', paint: FAVORITE });

    const paris = await add.execute({
      tripId,
      place: PARIS,
      paint: FAVORITE,
      autoPaintCountry: FRANCE,
    });
    expect(paris.ok && paris.value.value.paintedCountry).toBe(true);
    expect((await stops()).at(-1)?.transportFromPrev).toBe('plane');
    expect((await plans.get(tripId))?.paintedCountries[FRANCE.key]?.category).toBe('favorite');

    // RN-26: la misma ciudad otra vez es su 2.ª visita; el país ya estaba pintado.
    const again = await add.execute({
      tripId,
      place: PARIS,
      paint: FAVORITE,
      autoPaintCountry: FRANCE,
    });
    expect(again.ok && again.value.value).toMatchObject({ visit: 2, paintedCountry: false });
  });

  it('un viaje sin plan recibe uno nuevo con la parada como destino', async () => {
    const { add, stops } = setup(new InMemoryTripPlanRepository());
    const result = await add.execute({
      tripId: planTripId(5),
      place: PARIS,
      paint: FAVORITE,
      autoPaintCountry: null,
    });
    expect(result.ok && result.value.value.position).toBe(1);
    expect((await stops(5)).map((s) => s.place.name)).toEqual(['París']);
  });

  it('un lugar no válido no guarda nada', async () => {
    const { add, plans } = setup();
    const before = (await plans.get(planTripId(1)))!.meta.version;
    const result = await add.execute({
      tripId: planTripId(1),
      place: place('Nowhere', 200, 0),
      paint: FAVORITE,
      autoPaintCountry: null,
    });
    expect(result.ok).toBe(false);
    expect((await plans.get(planTripId(1)))!.meta.version).toBe(before);
  });

  it('RemoveRouteStop quita la parada; si no existe, STOP_NOT_FOUND', async () => {
    const { remove, stops } = setup();
    const tripId = planTripId(1);
    expect((await remove.execute({ tripId, stopId: stopId(11) })).ok).toBe(true);
    expect((await stops()).map((s) => s.place.name)).toEqual(['Tokio', 'Seúl']);
    const missing = await remove.execute({ tripId, stopId: stopId(11) });
    expect(!missing.ok && missing.error.code).toBe('STOP_NOT_FOUND');
  });

  it('MoveRouteStop reordena dentro de la ruta y no sale de sus límites', async () => {
    const { move, stops } = setup();
    const tripId = planTripId(1);
    expect((await move.execute({ tripId, stopId: stopId(12), toIndex: 0 })).ok).toBe(true);
    expect((await stops()).map((s) => s.place.name)).toEqual(['Seúl', 'Tokio', 'Kioto']);
    const out = await move.execute({ tripId, stopId: stopId(12), toIndex: 3 });
    expect(!out.ok && out.error.code).toBe('STOP_INDEX_OUT_OF_RANGE');
  });

  it('SetStopNights cambia las noches con un entero ≥ 0 (RN-28)', async () => {
    const { nights, stops } = setup();
    const tripId = planTripId(1);
    expect((await nights.execute({ tripId, stopId: stopId(11), nights: 5 })).ok).toBe(true);
    expect((await stops())[1].nights).toBe(5);
    const bad = await nights.execute({ tripId, stopId: stopId(11), nights: -1 });
    expect(!bad.ok && bad.error.code).toBe('STOP_NIGHTS_INVALID');
  });
});
