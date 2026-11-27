import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { planTripId, samplePlan } from '../testing/trip-plan-fixtures';
import type { Instant } from '@/shared/kernel/domain/time';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { FixedRateCatalog } from '../testing/fixed-rate-catalog';
import { budgetOf } from './budget.use-cases';
import {
  CopyTripPlan,
  GetPlanSummariesQuery,
  GetTripPlanQuery,
  ImportTripPlan,
  InvalidTripPlanError,
  RemoveTripPlan,
} from './trip-plan.use-cases';

describe('GetPlanSummariesQuery', () => {
  it('resume la ruta de agenda: países pintados, paradas, noches y km', async () => {
    const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
    const catalog = new FixedRateCatalog();
    const [summary] = await new GetPlanSummariesQuery(plans, catalog).execute([
      planTripId(1),
      planTripId(9),
    ]);
    expect(summary).toMatchObject({ tripId: planTripId(1), stops: 3, nights: 4 });
    expect([...summary!.countryKeys].sort()).toEqual(['392', '410']);
    // Tokio → Kioto (~370 km) → Seúl (~820 km), redondeado.
    expect(summary!.distanceKm).toBeGreaterThan(1000);
    expect(summary!.distanceKm).toBeLessThan(1400);
    // Estimado por persona en EUR de la ruta de agenda (aquí también es la de edición).
    expect(summary!.perPersonEstimateEur).toEqual({ amountMinor: 65000, currency: 'EUR' });
    expect(summary!.perPersonEstimateEur).toEqual(
      budgetOf(samplePlan(1), catalog).estimate.perPerson,
    );
  });
});

describe('CopyTripPlan', () => {
  const AT = '2026-11-26T09:00:00.000Z' as Instant;

  it('copia el plan con rutas y paradas nuevas y devuelve el mapa de paradas (C7)', async () => {
    const original = samplePlan(1);
    const plans = new InMemoryTripPlanRepository([original]);
    const map = await new CopyTripPlan(plans, new SequentialIdGenerator()).execute(
      planTripId(1),
      planTripId(2),
      AT,
    );
    const copy = await plans.get(planTripId(2));
    expect(copy?.meta).toEqual({ createdAt: AT, updatedAt: AT, version: 1 });
    expect(copy?.routes[0]?.id).not.toBe(original.routes[0]?.id);
    const originalStops = original.routes[0]!.stops.map((s) => s.id);
    expect([...map.keys()]).toEqual(originalStops);
    expect(copy?.routes[0]?.stops.map((s) => s.id)).toEqual(originalStops.map((id) => map.get(id)));
    expect(copy?.paintedCountries).toEqual(original.paintedCountries);
  });

  it('un viaje sin plan devuelve un mapa vacío y no crea nada', async () => {
    const plans = new InMemoryTripPlanRepository();
    const map = await new CopyTripPlan(plans, new SequentialIdGenerator()).execute(
      planTripId(1),
      planTripId(2),
      AT,
    );
    expect(map.size).toBe(0);
    expect(await plans.get(planTripId(2))).toBeNull();
  });
});

describe('GetTripPlanQuery', () => {
  it('devuelve el plan completo o null', async () => {
    const plan = samplePlan(1);
    const query = new GetTripPlanQuery(new InMemoryTripPlanRepository([plan]));
    expect(await query.execute(planTripId(1))).toEqual(plan);
    expect(await query.execute(planTripId(2))).toBeNull();
  });
});

describe('RemoveTripPlan e ImportTripPlan', () => {
  it('importa un plan válido y lo borra', async () => {
    const plans = new InMemoryTripPlanRepository();
    await new ImportTripPlan(plans).execute(samplePlan(1));
    expect(await plans.get(planTripId(1))).not.toBeNull();
    await new RemoveTripPlan(plans).execute(planTripId(1));
    expect(await plans.get(planTripId(1))).toBeNull();
  });

  it('rechaza un plan que no cumple las invariantes', async () => {
    const plans = new InMemoryTripPlanRepository();
    await expect(
      new ImportTripPlan(plans).execute({ ...samplePlan(1), routes: [] }),
    ).rejects.toBeInstanceOf(InvalidTripPlanError);
    expect(await plans.get(planTripId(1))).toBeNull();
  });
});
