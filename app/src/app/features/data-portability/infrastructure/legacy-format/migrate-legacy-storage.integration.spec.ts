import { isUuid } from '@/shared/kernel/domain/id';
import { toLegacyTrip } from '../../domain/backup-format';
import type { PortableTrip } from '../../domain/portable-trip';
import { EDGE_CASES, FIXTURES, raw } from '../../testing/legacy-fixtures';
import { portabilityHarness as harness } from '../../testing/portability-harness';
import { JsonLegacyFormatReader } from './json-legacy-format-reader';

const portabilityHarness = (
  ...args: Parameters<typeof harness> extends [unknown, ...infer R] ? R : never
) => harness(new JsonLegacyFormatReader(), ...args);
import { LEGACY_KEYS } from '../../application/legacy-storage-reader';
import type {
  MigrationOutcome,
  MigrationPreview,
} from '../../application/migrate-legacy-storage.use-case';

const V4_AND_PROFILE = {
  [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4),
  [LEGACY_KEYS.profileV1]: raw(FIXTURES.profileV1),
  [LEGACY_KEYS.themeV1]: FIXTURES.themeV1,
};

async function migrated(
  h: ReturnType<typeof portabilityHarness>,
  options: { useOlderFormats?: boolean } = {},
): Promise<MigrationOutcome> {
  const result = await h.migrate.execute(options);
  if (!result.ok) throw new Error(result.error.code);
  if (!('record' in result.value) || 'status' in result.value) throw new Error('no migró');
  return result.value as MigrationOutcome;
}

/** Todos los ids «propios» de un viaje V1 son UUID: nada de `trip_…`, `trv_…`, `stop_…`. */
function expectOnlyUuids(trip: PortableTrip) {
  const own = [
    trip.id,
    ...trip.routes.flatMap((r) => [r.id, ...r.pinnedCities.map((s) => s.id)]),
    ...trip.tripMeta.travelers.map((t) => t.id),
    ...trip.tripMeta.origins.map((o) => o.id),
    ...trip.booking.items.map((i) => i.id),
    ...trip.booking.payments.map((p) => p.id),
    ...trip.agenda.entries.map((e) => e.id),
  ];
  expect(own.filter((id) => !isUuid(id))).toEqual([]);
}

describe('MigrateLegacyStorage (TV1-022, TV1-023)', () => {
  it('vista previa sin escribir: recuentos, perfil a crear y ningún cambio en V1', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    const preview = await h.migrate.preview();
    expect(preview.ok).toBe(true);
    const value = (preview as { value: MigrationPreview }).value;
    expect(value.status).toBe('pending');
    if (value.status !== 'pending') return;
    expect(value.plan.candidates).toHaveLength(2);
    expect(value.plan.totals.routes).toBe(4);
    expect(value.profile.action).toBe('create');
    expect(h.gateway.applyCalls).toBe(0);
    expect(h.backups.backups).toHaveLength(0);
  });

  it('migra v4 + perfil: UUID nuevos, legacyId, snapshot previo y registro', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    const outcome = await migrated(h);
    expect(outcome.migratedTrips).toBe(2);
    const trips = await h.gateway.exportAll();
    expect(trips.map((t) => t.legacy!.id).sort()).toEqual(
      FIXTURES.multitripV4.trips.map((t) => t.id).sort(),
    );
    trips.forEach(expectOnlyUuids);
    expect(h.backups.backups.map((b) => b.reason)).toEqual(['pre-migration']);
    expect(h.log.records).toHaveLength(1);
    expect(outcome.record.backupId).toBe(h.backups.backups[0]!.id);
    expect(outcome.record.counts['trips']).toBe(2);
  });

  it('D-24/O1: el perfil vjr_… pasa a UUID determinista y los viajeroId apuntan a él', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    const outcome = await migrated(h);
    const profile = h.profiles.profile!;
    expect(outcome.profile).toEqual({ action: 'create', id: profile.id });
    expect(isUuid(profile.id)).toBe(true);
    expect(profile).toMatchObject({
      name: FIXTURES.profileV1.name,
      createdAt: FIXTURES.profileV1.createdAt,
      legacyId: FIXTURES.profileV1.id,
    });
    const linked = (await h.gateway.exportAll()).flatMap((t) =>
      t.tripMeta.travelers.filter((m) => m.viajeroId !== ''),
    );
    expect(linked.length).toBeGreaterThan(0);
    expect(new Set(linked.map((m) => m.viajeroId))).toEqual(new Set([profile.id]));
    expect(outcome.record.idMap[profile.id]).toBe(FIXTURES.profileV1.id);
    // Las notificaciones vistas llevan el id del viaje: se traducen y no reaparecen como nuevas.
    const tripA = (await h.gateway.exportAll()).find(
      (t) => t.legacy!.id === FIXTURES.multitripV4.trips[0]!.id,
    )!;
    expect(profile.seenNotifications).toHaveLength(3);
    expect(profile.seenNotifications.every((k) => k.includes(tripA.id))).toBe(true);
  });

  it('D-24: si ya hay un perfil V1, se conserva y los viajeroId se reasignan a su UUID', async () => {
    const existing = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Perfil V1',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    const h = portabilityHarness(V4_AND_PROFILE, existing);
    const outcome = await migrated(h);
    expect(outcome.profile).toEqual({ action: 'keep-v1', id: existing.id });
    expect(h.profiles.profile).toEqual(existing);
    const ids = (await h.gateway.exportAll()).flatMap((t) =>
      t.tripMeta.travelers.map((m) => m.viajeroId).filter((v) => v !== ''),
    );
    expect(new Set(ids)).toEqual(new Set([existing.id]));
    expect(outcome.warnings.map((w) => w.code)).toContain('PROFILE_KEPT_V1');
  });

  it('es idempotente: la segunda ejecución no escribe nada y devuelve el mismo registro', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    const first = await migrated(h);
    const before = await h.gateway.exportAll();
    const again = await h.migrate.execute();
    expect(again.ok && again.value).toEqual({ status: 'already-migrated', record: first.record });
    expect(await h.gateway.exportAll()).toEqual(before);
    expect(h.backups.backups).toHaveLength(1);
    expect(h.gateway.applyCalls).toBe(1);
  });

  it('cambiar el tema en V1 (misma clave) no dispara otra migración', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    await migrated(h);
    h.storage.values[LEGACY_KEYS.themeV1] = 'obsidian';
    const again = await h.migrate.execute();
    expect(again.ok && 'status' in again.value && again.value.status).toBe('already-migrated');
  });

  it('es determinista: dos dispositivos con los mismos datos obtienen los mismos UUID', async () => {
    const a = portabilityHarness(V4_AND_PROFILE);
    const b = portabilityHarness(V4_AND_PROFILE);
    await migrated(a);
    await migrated(b);
    const ids = async (h: typeof a) => (await h.gateway.exportAll()).map((t) => t.id).sort();
    expect(await ids(a)).toEqual(await ids(b));
    expect(a.profiles.profile!.id).toBe(b.profiles.profile!.id);
  });

  it('si la fuente cambia, solo entran los viajes nuevos: no duplica ni pisa lo ya migrado', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    await migrated(h);
    const tripA = (await h.gateway.exportAll())[0]!;
    // El usuario edita el viaje en V1…
    h.gateway.trips.set(tripA.id, {
      ...tripA,
      tripMeta: { ...tripA.tripMeta, title: 'Editado en V1' },
    });
    // …y sigue usando la app antigua, que añade un viaje.
    const extra = structuredClone(EDGE_CASES.monedaCop.trips[0]!);
    h.storage.values[LEGACY_KEYS.multitripV4] = raw({
      ...FIXTURES.multitripV4,
      trips: [...FIXTURES.multitripV4.trips, extra],
    });
    const second = await migrated(h);
    expect(second.migratedTrips).toBe(1);
    expect(second.skippedTrips).toBe(2);
    expect(h.gateway.trips.get(tripA.id)!.tripMeta.title).toBe('Editado en V1');
    expect(h.gateway.trips.size).toBe(3);
    expect(h.log.records).toHaveLength(2);
  });

  it('no escribe ni borra ninguna clave legacy (D-26): el almacén queda idéntico', async () => {
    const h = portabilityHarness({
      ...V4_AND_PROFILE,
      [LEGACY_KEYS.savedMapV3]: raw(FIXTURES.savedMapV3),
    });
    const before = structuredClone(h.storage.values);
    await migrated(h);
    expect(h.storage.values).toEqual(before);
    // El puerto ni siquiera ofrece escribir: solo `read`.
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(h.storage))).toEqual([
      'constructor',
      'read',
    ]);
  });

  it('round-trip v4 → modelo V1 → v4 sin pérdida (ADR-005)', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    await migrated(h);
    const back = (await h.gateway.exportAll()).map(toLegacyTrip);
    const byId = (list: readonly Record<string, unknown>[]) =>
      [...list].sort((x, y) => String(x['id']).localeCompare(String(y['id'])));
    expect(byId(back)).toEqual(byId(FIXTURES.multitripV4.trips));
  });

  it('round-trip con integrante huérfano: la referencia se conserva y se señala', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(EDGE_CASES.integranteHuerfano) });
    const outcome = await migrated(h);
    expect(outcome.warnings.filter((w) => w.code === 'ORPHAN_REFERENCE').length).toBeGreaterThan(0);
    const back = (await h.gateway.exportAll()).map(toLegacyTrip);
    expect(back).toEqual(EDGE_CASES.integranteHuerfano.trips);
  });

  it('las rutas copiadas ya no comparten ids de parada (ADR-019)', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    await migrated(h);
    const tripA = (await h.gateway.exportAll()).find((t) => t.routes.length === 3)!;
    const stopIds = tripA.routes.flatMap((r) => r.pinnedCities.map((s) => s.id));
    expect(new Set(stopIds).size).toBe(stopIds.length);
  });

  it('v3 sin v4: un único viaje; v2 también', async () => {
    for (const [key, value] of [
      [LEGACY_KEYS.savedMapV3, FIXTURES.savedMapV3],
      [LEGACY_KEYS.savedMapV2, FIXTURES.savedMapV2],
    ] as const) {
      const h = portabilityHarness({ [key]: raw(value) });
      const outcome = await migrated(h);
      expect(outcome.migratedTrips).toBe(1);
      expect((await h.gateway.exportAll())[0]!.legacy!.id).toBe('trip_migrated_1');
    }
  });

  it('M2: con v4 truncado no migra nada hasta que el usuario elige v3, y luego no vuelve a bloquear', async () => {
    const h = portabilityHarness({
      [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4).slice(0, 500),
      [LEGACY_KEYS.savedMapV3]: raw(FIXTURES.savedMapV3),
    });
    const preview = await h.migrate.preview();
    expect(preview.ok && preview.value).toEqual({
      status: 'blocked',
      reason: 'LEGACY_V4_UNREADABLE',
      olderAvailable: true,
    });
    const blocked = await h.migrate.execute();
    expect(blocked.ok && 'status' in blocked.value && blocked.value.status).toBe('blocked');
    expect(h.gateway.applyCalls).toBe(0);
    expect(h.backups.backups).toHaveLength(0);
    expect(h.log.records).toHaveLength(0);

    const chosen = await migrated(h, { useOlderFormats: true });
    expect(chosen.migratedTrips).toBe(1);
    expect(chosen.warnings.map((w) => w.code)).toContain('LEGACY_V4_UNREADABLE');
    // El snapshot previo guarda el v4 truncado tal cual: nada se pierde.
    const backup = JSON.parse(h.backups.backups[0]!.payload);
    expect(backup.legacySources[0]).toMatchObject({ key: LEGACY_KEYS.multitripV4 });
    const again = await h.migrate.preview();
    expect(again.ok && again.value.status).toBe('already-migrated');
  });

  it('sin datos legacy: nada que migrar y nada escrito', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.themeV1]: 'daylight' });
    const result = await h.migrate.execute();
    expect(result.ok && result.value).toEqual({ status: 'nothing-to-migrate' });
    expect(h.backups.backups).toHaveLength(0);
    expect(h.log.records).toHaveLength(0);
  });

  it('si no se puede guardar el snapshot previo, no migra nada', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    h.backups.failNextSave = true;
    const result = await h.migrate.execute();
    expect(!result.ok && result.error.code).toBe('BACKUP_NOT_SAVED');
    expect(h.gateway.trips.size).toBe(0);
    expect(h.profiles.profile).toBeNull();
    expect(h.log.records).toHaveLength(0);
  });

  it('si falla la escritura, no registra la migración y se puede reintentar', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    h.gateway.failNextApply = true;
    const failed = await h.migrate.execute();
    expect(!failed.ok && failed.error.code).toBe('IMPORT_NOT_PERSISTED');
    expect(h.log.records).toHaveLength(0);
    const retry = await migrated(h);
    expect(retry.migratedTrips).toBe(2);
  });

  it('el snapshot previo guarda el valor crudo de cada clave legacy y se puede restaurar', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    const outcome = await migrated(h);
    const backup = JSON.parse(h.backups.backups[0]!.payload);
    expect(backup.legacySources.map((s: { key: string }) => s.key)).toEqual([
      LEGACY_KEYS.multitripV4,
      LEGACY_KEYS.profileV1,
      LEGACY_KEYS.themeV1,
    ]);
    expect(backup.legacySources[0].raw).toBe(V4_AND_PROFILE[LEGACY_KEYS.multitripV4]);
    // Restaurar el snapshot previo devuelve V1 al estado anterior a migrar (sin viajes).
    const restored = await h.restore.execute(outcome.record.backupId, { confirmed: true });
    expect(restored.ok && restored.value.removedTrips).toBe(2);
    expect(h.gateway.trips.size).toBe(0);
  });

  it('M3: migrar → restaurar el snapshot previo → migrar de nuevo vuelve a funcionar', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    const first = await migrated(h);
    const ids = [...h.gateway.trips.keys()].sort();
    const restored = await h.restore.execute(first.record.backupId, { confirmed: true });
    expect(restored.ok && restored.value.revokedMigrations).toBe(1);
    expect(h.log.records).toHaveLength(0);
    expect((await h.migrate.preview()).ok).toBe(true);
    const second = await migrated(h);
    expect(second.migratedTrips).toBe(2);
    // Mismos UUID deterministas que la primera vez.
    expect([...h.gateway.trips.keys()].sort()).toEqual(ids);
  });

  it('M3: restaurar un snapshot anterior a otro de importación no revoca migraciones previas', async () => {
    const h = portabilityHarness({ [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4) });
    await migrated(h);
    h.clock.set('2026-11-27T10:00:00.000Z');
    const plan = await h.preview.execute({ text: raw(FIXTURES.exportUnViajeV3), sizeBytes: 10 });
    if (!plan.ok) throw new Error(plan.error.code);
    const applied = await h.apply.execute(plan.value, { kind: 'replace-all', confirmed: true });
    if (!applied.ok) throw new Error(applied.error.code);
    const restored = await h.restore.execute(applied.value.backupId!, { confirmed: true });
    expect(restored.ok && restored.value.revokedMigrations).toBe(0);
    expect(h.log.records).toHaveLength(1);
  });

  it('GetMigrationStatusQuery solo expone nombres de clave, nunca su contenido', async () => {
    const h = portabilityHarness(V4_AND_PROFILE);
    expect(await h.status.execute()).toEqual({
      legacyKeys: [LEGACY_KEYS.multitripV4, LEGACY_KEYS.profileV1, LEGACY_KEYS.themeV1],
      lastMigration: null,
    });
    const outcome = await migrated(h);
    expect((await h.status.execute()).lastMigration).toEqual(outcome.record);
  });
});
