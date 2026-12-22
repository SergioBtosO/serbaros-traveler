import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { domainError } from '@/shared/kernel/domain/domain-error';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { duplicateRoute, editingRoute, type TripPlan } from '../domain/trip-plan';
import { InMemoryTripOrigins } from '../testing/in-memory-trip-origins';
import { InMemoryTripPlanRepository } from '../testing/in-memory-trip-plan-repository';
import { StubPlanTripReader } from '../testing/stub-plan-trip-reader';
import { planTripId, routeId, samplePlan, stopId } from '../testing/trip-plan-fixtures';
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

function setup(members: readonly { name: string }[] = [], initialPlan: TripPlan = samplePlan(1)) {
  const plans = new InMemoryTripPlanRepository([initialPlan]);
  const origins = new InMemoryTripOrigins(members);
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

  it('al convertir la 1.ª parada de la agenda, reasigna al nuevo origen a quienes vivían en el destino', async () => {
    const { useCase, origins } = setup([{ name: 'Ana' }, { name: 'Luis' }]);
    await origins.update(planTripId(1), 'destination', null, [origins.members[0]!.id]);

    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(10) });
    expect(result.ok).toBe(true);
    const tokioOrigin = origins.origins.find((o) => o.name === 'Tokio');
    expect(tokioOrigin).toBeDefined();
    expect(origins.members[0]!.livesIn).toBe(tokioOrigin!.id);
    expect(origins.members[1]!.livesIn).toBeNull();
    expect(result.ok && result.value.origins.members[0]!.livesIn).toBe(tokioOrigin!.id);
  });

  it('si la ciudad ya era un origen, conserva sus residentes y añade a quienes vivían en el destino', async () => {
    const { useCase, origins, stops } = setup([{ name: 'Ana' }, { name: 'Luis' }]);
    const added = await origins.add(planTripId(1), { name: 'tokio', countryName: '', point: null });
    if (!added.ok) throw new Error(added.error.code);
    const tokioId = added.value.origins[0]!.id;
    await origins.update(planTripId(1), tokioId, null, [origins.members[1]!.id]);
    await origins.update(planTripId(1), 'destination', null, [origins.members[0]!.id]);

    const result = await useCase.execute({ tripId: planTripId(1), stopId: stopId(10) });
    expect(result.ok).toBe(true);
    expect(origins.origins).toHaveLength(1);
    expect(await stops()).toHaveLength(2);
    expect(origins.members[0]!.livesIn).toBe(tokioId);
    expect(origins.members[1]!.livesIn).toBe(tokioId);
  });

  it('si convierte una parada no inicial o de una ruta alternativa, no cambia a quienes viven en el destino', async () => {
    const { useCase, origins } = setup([{ name: 'Ana' }]);
    await origins.update(planTripId(1), 'destination', null, [origins.members[0]!.id]);
    const mid = await useCase.execute({ tripId: planTripId(1), stopId: stopId(11) });
    expect(mid.ok).toBe(true);
    expect(origins.members[0]!.livesIn).toBe('destination');

    const base = samplePlan(1);
    let seq = 0;
    const dup = duplicateRoute(base, routeId(10), {
      id: routeId(11),
      createdAt: base.meta.createdAt,
      newStopId: () => stopId(20 + seq++),
    });
    if (!dup.ok) throw new Error(dup.error.code);
    const alt = setup([{ name: 'Ana' }], dup.value.plan);
    await alt.origins.update(planTripId(1), 'destination', null, [alt.origins.members[0]!.id]);

    const res = await alt.useCase.execute({ tripId: planTripId(1), stopId: stopId(20) });
    expect(res.ok).toBe(true);
    expect(alt.origins.origins.map((o) => o.name)).toEqual(['Tokio']);
    expect(alt.origins.members[0]!.livesIn).toBe('destination');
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
