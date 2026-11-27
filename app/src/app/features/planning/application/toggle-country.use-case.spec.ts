import type { Currency } from '@/shared/kernel/domain/currency';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { parseCountryKey, type CountryRef, type PaintStyle } from '../domain/painted-country';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { planTripId, samplePlan } from '../testing/trip-plan-fixtures';
import { ToggleCountry } from './toggle-country.use-case';
import { PlanTripReader } from './plan-trip-reader';

class StubTripReader extends PlanTripReader {
  constructor(private readonly currencies: ReadonlyMap<string, Currency> = new Map()) {
    super();
  }
  async baseCurrency(tripId: TripId): Promise<Currency | null> {
    return this.currencies.get(tripId) ?? null;
  }
}

const SPAIN: CountryRef = { key: parseCountryKey('724')!, nameEs: 'España', nameEn: 'Spain' };
const VISITED: PaintStyle = { color: '#10b981', category: 'visited' };
const FAVORITE: PaintStyle = { color: '#f43f5e', category: 'favorite' };

function setup(options: { plans?: InMemoryTripPlanRepository; trips?: StubTripReader } = {}) {
  const plans = options.plans ?? new InMemoryTripPlanRepository([samplePlan(1)]);
  const useCase = new ToggleCountry(
    plans,
    options.trips ?? new StubTripReader(),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  return { plans, useCase };
}

describe('ToggleCountry (RN-31, TV1-027)', () => {
  it('pinta, recolorea y desmarca un país, y guarda cada cambio', async () => {
    const { plans, useCase } = setup();
    const tripId = planTripId(1);

    const painted = await useCase.execute({ tripId, country: SPAIN, brush: VISITED });
    expect(painted.ok && painted.value.outcome).toBe('painted');
    expect((await plans.get(tripId))?.paintedCountries[SPAIN.key]).toEqual({
      ...VISITED,
      nameEs: 'España',
      nameEn: 'Spain',
    });

    const recolored = await useCase.execute({ tripId, country: SPAIN, brush: FAVORITE });
    expect(recolored.ok && recolored.value.outcome).toBe('recolored');
    expect((await plans.get(tripId))?.paintedCountries[SPAIN.key]?.category).toBe('favorite');

    const unpainted = await useCase.execute({ tripId, country: SPAIN, brush: FAVORITE });
    expect(unpainted.ok && unpainted.value.outcome).toBe('unpainted');
    const saved = await plans.get(tripId);
    expect(saved?.paintedCountries[SPAIN.key]).toBeUndefined();
    // Tres escrituras sobre la versión 1 del fixture.
    expect(saved?.meta.version).toBe(4);
  });

  it('un viaje sin plan recibe uno nuevo con «Ruta 1» y la moneda base del viaje', async () => {
    const tripId = planTripId(7);
    const { plans, useCase } = setup({
      plans: new InMemoryTripPlanRepository(),
      trips: new StubTripReader(new Map([[tripId, 'COP' as Currency]])),
    });

    const result = await useCase.execute({ tripId, country: SPAIN, brush: VISITED });
    expect(result.ok).toBe(true);
    const plan = await plans.get(tripId);
    expect(plan?.routes.map((r) => r.name)).toEqual(['Ruta 1']);
    expect(plan?.agendaRouteId).toBe(plan?.routes[0].id);
    expect(plan?.budget.displayCurrency).toBe('COP');
    expect(plan?.meta.version).toBe(1);
    expect(Object.keys(plan?.paintedCountries ?? {})).toEqual(['724']);
  });

  it('no crea un plan para un viaje que no existe', async () => {
    const { plans, useCase } = setup({ plans: new InMemoryTripPlanRepository() });
    const result = await useCase.execute({ tripId: planTripId(9), country: SPAIN, brush: VISITED });
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_FOUND');
    expect(await plans.get(planTripId(9))).toBeNull();
  });

  it('rechaza un pincel con un color no válido', async () => {
    const { useCase } = setup();
    const result = await useCase.execute({
      tripId: planTripId(1),
      country: SPAIN,
      brush: { color: 'rojo', category: 'custom' },
    });
    expect(result.ok).toBe(false);
  });

  it('traduce los fallos al guardar: conflicto con otra pestaña o almacenamiento lleno', async () => {
    const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
    const { useCase } = setup({ plans });
    const tripId = planTripId(1);
    const stale = await plans.get(tripId);
    await useCase.execute({ tripId, country: SPAIN, brush: VISITED });
    // Otra pestaña guarda la versión que esta ya había leído.
    vi.spyOn(plans, 'get').mockResolvedValueOnce(stale);
    const conflict = await useCase.execute({ tripId, country: SPAIN, brush: FAVORITE });
    expect(!conflict.ok && conflict.error.code).toBe('PLAN_CHANGED_ELSEWHERE');

    plans.failWrites = true;
    const full = await useCase.execute({ tripId, country: SPAIN, brush: FAVORITE });
    expect(!full.ok && full.error.code).toBe('PLAN_NOT_PERSISTED');
  });

  it('si no puede leer el plan, devuelve PLAN_UNAVAILABLE', async () => {
    const plans = new InMemoryTripPlanRepository();
    vi.spyOn(plans, 'get').mockRejectedValue(new DOMException('Bloqueado', 'InvalidStateError'));
    const { useCase } = setup({ plans });
    const result = await useCase.execute({ tripId: planTripId(1), country: SPAIN, brush: VISITED });
    expect(!result.ok && result.error.code).toBe('PLAN_UNAVAILABLE');
  });
});
