import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { planTripId, samplePlan } from '../testing/trip-plan-fixtures';
import {
  GetPlanSummariesQuery,
  ImportTripPlan,
  InvalidTripPlanError,
  RemoveTripPlan,
} from './trip-plan.use-cases';

describe('GetPlanSummariesQuery', () => {
  it('resume la ruta de agenda: países pintados, paradas, noches y km', async () => {
    const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
    const [summary] = await new GetPlanSummariesQuery(plans).execute([
      planTripId(1),
      planTripId(9),
    ]);
    expect(summary).toMatchObject({ tripId: planTripId(1), stops: 3, nights: 4 });
    expect([...summary!.countryKeys].sort()).toEqual(['392', '410']);
    // Tokio → Kioto (~370 km) → Seúl (~820 km), redondeado.
    expect(summary!.distanceKm).toBeGreaterThan(1000);
    expect(summary!.distanceKm).toBeLessThan(1400);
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
