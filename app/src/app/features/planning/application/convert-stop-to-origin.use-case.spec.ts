import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { editingRoute, type TripPlan } from '../domain/trip-plan';
import { InMemoryTripOrigins } from '../testing/in-memory-trip-origins';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
import { ConvertStopToOrigin } from './convert-stop-to-origin.use-case';
import { PlanEditor } from './plan-editor';

/** Transacción en memoria: si el trabajo lanza, se restaura el plan guardado antes. */
class SnapshotTransactionRunner extends TransactionRunner {
  constructor(private readonly plans: InMemoryTripPlanRepository) {
    super();
  }
  async run<T>(work: () => Promise<T>): Promise<T> {
    const before = await this.plans.get(planTripId(1));
    try {
      return await work();
    } catch (cause) {
      if (before) {
        (this.plans as unknown as { store: Map<string, TripPlan> }).store.set(
          before.tripId,
          before,
        );
      }
      throw cause;
    }
  }
}

function setup() {
  const plans = new InMemoryTripPlanRepository([samplePlan(1)]);
  const origins = new InMemoryTripOrigins();
  const editor = new PlanEditor(
    plans,
    new StubPlanTripReader(),
    new SequentialIdGenerator(),
    new FixedClock(),
  );
  const useCase = new ConvertStopToOrigin(editor, origins, new SnapshotTransactionRunner(plans));
  return {
    plans,
    origins,
    useCase,
    stops: async () => editingRoute((await plans.get(planTripId(1)))!).stops,
  };
}

describe('ConvertStopToOrigin (TV1-029)', () => {
  it('quita la parada de la ruta y su ciudad pasa a ser un origen', async () => {
    const { useCase, origins, stops } = setup();
    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(10) });
    expect(result.ok).toBe(true);
    // La 1.ª parada era el destino: Kioto pasa a serlo (RN-17).
    expect((await stops()).map((s) => s.place.name)).toEqual(['Kioto', 'Seúl']);
    expect(origins.origins.map((o) => o.name)).toEqual(['Tokio']);
    expect(result.ok && result.value.origins.origins).toHaveLength(1);
  });

  it('si la ciudad ya era un origen, solo quita la parada (RN-15)', async () => {
    const { useCase, origins, stops } = setup();
    await origins.add(planTripId(1), { name: 'tokio', countryName: '', point: null });
    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(10) });
    expect(result.ok).toBe(true);
    expect(origins.origins).toHaveLength(1);
    expect(await stops()).toHaveLength(2);
  });

  it('si no se puede crear el origen, la parada sigue en la ruta', async () => {
    const { useCase, origins, stops } = setup();
    origins.failWith = domainError('TRIP_NOT_PERSISTED', 'cuota');
    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(10) });
    expect(!result.ok && result.error.code).toBe('TRIP_NOT_PERSISTED');
    expect(await stops()).toHaveLength(3);
  });

  it('una parada que no está en la ruta da STOP_NOT_FOUND', async () => {
    const { useCase } = setup();
    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(99) });
    expect(!result.ok && result.error.code).toBe('STOP_NOT_FOUND');
  });
});
