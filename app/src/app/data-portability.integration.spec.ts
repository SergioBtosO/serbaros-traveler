import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { prepareTrips } from '@/features/data-portability/application/trip-preparation';
import type { PortableTrip } from '@/features/data-portability/domain/portable-trip';
import { countTrip } from '@/features/data-portability/domain/portable-trip';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';

/**
 * Integración del `TripDataGateway` real (B1) con trips, planning y profile sobre IndexedDB
 * (fake-indexeddb): transacción única, payload pendiente, reemplazo y atomicidad.
 */
let n = 0;
function setup() {
  const clock = new FixedClock(NOW);
  const db = new TravelerDb(`portability-int-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const injector = createEnvironmentInjector(
    [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      { provide: Clock, useValue: clock },
      provideProfileFeature(),
      provideTripsFeature(),
      providePlanningFeature(),
      provideBookingsFeature(),
      providePendingTripPayloads(),
      provideAgendaFeature(),
      provideFinanceFeature(),
      DexieTripDataGateway,
    ],
    TestBed.inject(EnvironmentInjector),
  );
  return {
    db,
    clock,
    gateway: injector.get(DexieTripDataGateway),
    activity: injector.get(ActivityLog),
  };
}

async function tripsOf(fixture: unknown): Promise<readonly PortableTrip[]> {
  const parsed = new JsonLegacyFormatReader().parseFile(JSON.stringify(fixture), NOW);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const ids = new SequentialIdGenerator();
  return (await prepareTrips(parsed.value.trips, { kind: 'fresh', ids }, () => null)).trips;
}

const AFTER = '2028-01-10T11:00:00.000Z';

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

  it('RN-10: el respaldo exporta la bitácora de V1 con la importada, y al restaurar se sigue viendo', async () => {
    const { gateway, activity } = setup();
    const { trips } = await gateway.conform(await tripsOf(FIXTURES.exportUnificado));
    await gateway.apply({ put: trips, delete: [] });
    const tripId = trips[0]!.id;
    const importedBefore = (await activity.list(tripId)).length;
    await activity.record(tripId, {
      category: 'route',
      text: 'Ruta elegida para la agenda: Ruta 1',
    });

    const exported = (await gateway.exportAll()).find((t) => t.id === tripId)!;
    expect(exported.history).toContainEqual(
      expect.objectContaining({
        category: 'route',
        message: 'Ruta elegida para la agenda: Ruta 1',
      }),
    );
    expect(exported.history).toHaveLength(Math.min(50, importedBefore + 1));

    // Restaurar = reemplazar todo: la entrada de V1 vuelve como historial importado.
    await gateway.apply({ put: [exported], delete: [], replaceAll: true });
    const restored = await activity.list(tripId);
    expect(restored).toContainEqual(
      expect.objectContaining({ text: 'Ruta elegida para la agenda: Ruta 1', imported: true }),
    );
    expect(await activity.recorded(tripId)).toEqual([]);
  });

  it('M3: tras «Borrar historial», exportar y restaurar no devuelve lo borrado; lo escrito después se conserva y el respaldo de seguridad lo guarda todo', async () => {
    const { db, clock, gateway, activity } = setup();
    const { trips } = await gateway.conform(await tripsOf(FIXTURES.exportUnificado));
    await gateway.apply({ put: trips, delete: [] });
    const tripId = trips[0]!.id;
    expect((await activity.list(tripId)).some((e) => e.imported)).toBe(true);
    // El historial legacy de la fixture llega hasta 2027: el borrado es posterior.
    clock.set('2028-01-10T10:00:00.000Z');
    await activity.record(tripId, { category: 'route', text: 'Antes de borrar' });

    await activity.clear(tripId);
    expect(await activity.list(tripId)).toEqual([]);
    clock.set(AFTER);
    await activity.record(tripId, { category: 'member', text: 'Después de borrar' });

    // El respaldo de seguridad (completo) conserva el historial importado oculto, nunca se pierde sin
    // respaldo; lo de V1 anterior al borrado ya no existe.
    const complete = (await gateway.exportAll()).find((t) => t.id === tripId)!;
    const importedCount = trips[0]!.history.length;
    expect(complete.history).toHaveLength(Math.min(50, importedCount + 1));
    expect(complete.history.map((h) => h.message)).not.toContain('Antes de borrar');

    // «Exportar respaldo» lleva lo que ve el Resumen.
    const exported = (await gateway.exportAll({ activity: 'visible' })).find(
      (t) => t.id === tripId,
    )!;
    expect(exported.history.map((h) => h.message)).toEqual(['Después de borrar']);
    expect(exported.history[0]).toEqual({
      id: expect.any(String),
      ts: AFTER,
      category: 'member',
      message: 'Después de borrar',
    });

    // Restaurar = reemplazar todo: borra la marca de «Borrar historial», y aun así no reaparece nada.
    await gateway.apply({ put: [exported], delete: [], replaceAll: true });
    expect(await db.meta.get(`activity-cleared:${tripId}`)).toBeUndefined();
    expect((await activity.list(tripId)).map((e) => e.text)).toEqual(['Después de borrar']);
  });

  it('M3: sin «Borrar historial», el historial importado viaja intacto en el respaldo', async () => {
    const { gateway } = setup();
    const { trips } = await gateway.conform(await tripsOf(FIXTURES.exportUnificado));
    await gateway.apply({ put: trips, delete: [] });
    const exported = await gateway.exportAll();
    expect(byId(exported).map((t) => t.history)).toEqual(byId(trips).map((t) => t.history));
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
