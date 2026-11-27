import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { prepareTrips } from '@/features/data-portability/application/trip-preparation';
import type { PortableTrip } from '@/features/data-portability/domain/portable-trip';
import { countTrip } from '@/features/data-portability/domain/portable-trip';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { Clock } from '@/shared/kernel/application/clock';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';

/**
 * Integración del `TripDataGateway` real (B1) con trips, planning y profile sobre IndexedDB
 * (fake-indexeddb): transacción única, payload pendiente, reemplazo y atomicidad.
 */
let n = 0;
function setup() {
  const db = new TravelerDb(`portability-int-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const injector = createEnvironmentInjector(
    [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      { provide: Clock, useValue: new FixedClock(NOW) },
      provideProfileFeature(),
      provideTripsFeature(),
      providePlanningFeature(),
      DexieTripDataGateway,
    ],
    TestBed.inject(EnvironmentInjector),
  );
  return { db, gateway: injector.get(DexieTripDataGateway) };
}

async function tripsOf(fixture: unknown): Promise<readonly PortableTrip[]> {
  const parsed = new JsonLegacyFormatReader().parseFile(JSON.stringify(fixture), NOW);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const ids = new SequentialIdGenerator();
  return (await prepareTrips(parsed.value.trips, { kind: 'fresh', ids }, () => null)).trips;
}

const byId = (list: readonly PortableTrip[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

describe('DexieTripDataGateway (integración con trips, planning y profile)', () => {
  it('escribe Trip, TripPlan y legacyPayloads en una transacción y los relee sin pérdida', async () => {
    const { db, gateway } = setup();
    const { trips } = await gateway.conform(await tripsOf(FIXTURES.exportUnificado));
    await gateway.apply({ put: trips, delete: [] });
    expect(await db.trips.count()).toBe(2);
    expect(await db.tripPlans.count()).toBe(2);
    expect(await db.legacyPayloads.count()).toBeGreaterThan(0);
    const stored = await gateway.exportAll();
    expect(byId(stored)).toEqual(byId(trips));
    expect(byId(stored).map(countTrip)).toEqual(byId(trips).map(countTrip));
    expect((await gateway.list()).map((t) => t.legacyId).sort()).toEqual(
      FIXTURES.exportUnificado.trips.map((t) => t.id).sort(),
    );
  });

  it('reemplazar = borrar + importar en la misma transacción, también el payload', async () => {
    const { db, gateway } = setup();
    const { trips } = await gateway.conform(await tripsOf(FIXTURES.exportUnificado));
    await gateway.apply({ put: trips, delete: [] });
    const [a] = trips;
    const edited: PortableTrip = {
      ...a!,
      tripMeta: { ...a!.tripMeta, title: 'Reemplazado' },
      booking: { ...a!.booking, items: [] },
    };
    await gateway.apply({ put: [edited], delete: [] });
    const again = (await gateway.exportAll()).find((t) => t.id === a!.id)!;
    expect(again.tripMeta.title).toBe('Reemplazado');
    expect(again.booking.items).toEqual([]);
    expect(await db.trips.count()).toBe(2);
    await gateway.apply({ put: [], delete: [a!.id] });
    expect(await db.trips.count()).toBe(1);
    expect(await db.legacyPayloads.get(a!.id)).toBeUndefined();
  });

  it('es todo o nada: si un viaje no es válido, no queda escrito ninguno', async () => {
    const { db, gateway } = setup();
    const [a, b] = (await gateway.conform(await tripsOf(FIXTURES.exportUnificado))).trips;
    const member = b!.tripMeta.travelers[0]!;
    const broken: PortableTrip = {
      ...b!,
      tripMeta: { ...b!.tripMeta, travelers: [member, { ...member }] }, // id de integrante repetido
    };
    await expect(gateway.apply({ put: [a!, broken], delete: [] })).rejects.toThrow();
    expect(await db.trips.count()).toBe(0);
    expect(await db.tripPlans.count()).toBe(0);
    expect(await db.legacyPayloads.count()).toBe(0);
  });

  it('el perfil se restaura en la misma transacción (m9)', async () => {
    const { db, gateway } = setup();
    const profile = {
      id: '00000000-0000-4000-8000-0000000000aa',
      name: 'Viajera Ejemplo',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    await gateway.apply({ put: [], delete: [], restoreProfile: profile });
    expect(await db.profile.get('current')).toMatchObject({ id: profile.id, name: profile.name });
  });

  it('m1: DexieTripDataGateway.apply con replaceAll vacía viajes previos dentro de la transacción', async () => {
    const { db, gateway } = setup();
    const [a, b] = await tripsOf(FIXTURES.multitripV4);
    await gateway.apply({ put: [a!, b!], delete: [] });
    expect(await db.trips.count()).toBe(2);

    await gateway.apply({ put: [a!], delete: [], replaceAll: true });
    expect(await db.trips.count()).toBe(1);
    expect(await db.trips.get(a!.id)).toBeDefined();
    expect(await db.trips.get(b!.id)).toBeUndefined();
  });
});
