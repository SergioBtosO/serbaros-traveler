import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
import {
  ExportTripAgenda,
  RemoveTripAgenda,
  RestoreTripAgenda,
} from '@/features/agenda/public-api';
import {
  ExportTripBookings,
  RemoveTripBookings,
  RestoreTripBookings,
} from '@/features/bookings/public-api';
import { AddAgendaEntry } from '@/features/agenda/application/agenda-entry.use-cases';
import { ExperienceRepository } from '@/features/agenda/application/agenda-repositories';
import { ConsumeLegacyAgendaPayload } from '@/features/agenda/application/consume-legacy-agenda.use-case';
import { SetGateCheck } from '@/features/bookings/application/booking.use-cases';
import { provideBookingsFeature } from '@/features/bookings/bookings.providers';
import { provideFinanceFeature } from '@/features/finance/finance.providers';
import { ApplyImport } from '@/features/data-portability/application/apply-import.use-case';
import { ExportBackup } from '@/features/data-portability/application/export-backup.use-case';
import { PreviewImport } from '@/features/data-portability/application/preview-import.use-case';
import { RestoreBackup } from '@/features/data-portability/application/restore-backup.use-case';
import {
  prepareTrips,
  snapshotCurrentData,
} from '@/features/data-portability/application/trip-preparation';
import {
  NATIVE_VERSION,
  type ExportOptions,
} from '@/features/data-portability/domain/backup-format';
import type { ImportStrategy } from '@/features/data-portability/domain/import-plan';
import { MAX_IMAGE_BYTES } from '@/features/data-portability/domain/import-limits';
import { countTrip, type PortableTrip } from '@/features/data-portability/domain/portable-trip';
import { DexieMigrationLog } from '@/features/data-portability/infrastructure/dexie/dexie-migration-log';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { providePendingTripPayloads } from '@/features/data-portability/pending-payload.providers';
import {
  InMemoryBackupStore,
  InMemoryLegacyStorageReader,
  InMemoryProfileGateway,
  RecordingFileExporter,
  TestHasher,
} from '@/features/data-portability/testing/in-memory-portability-doubles';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { providePlanningFeature } from '@/features/planning/planning.providers';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { useBlobSafeStructuredClone } from '@/shared/infrastructure/files/testing/blob-safe-clone';
import { blobBytes, syntheticFile } from '@/shared/infrastructure/files/testing/synthetic-files';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';

/**
 * Adenda S05 de ADR-005: el respaldo nativo v6 exporta lo consumido del payload legacy **una sola
 * vez** (tablas de reservas y agenda + payload solo con lo no consumido), y el import no lo vuelve a
 * consumir. Todo sobre IndexedDB (fake-indexeddb) con los adaptadores reales de cada feature.
 */
let n = 0;
function setup() {
  const clock = new FixedClock(NOW);
  const db = new TravelerDb(`s05-export-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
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
      DexieMigrationLog,
    ],
    TestBed.inject(EnvironmentInjector),
  );
  const gateway = injector.get(DexieTripDataGateway);
  const reader = new JsonLegacyFormatReader();
  const hasher = new TestHasher();
  const profiles = new InMemoryProfileGateway(null);
  const backups = new InMemoryBackupStore();
  const ids = new SequentialIdGenerator();
  const exporter = new RecordingFileExporter();
  const storage = new InMemoryLegacyStorageReader({});
  return {
    db,
    ids,
    injector,
    gateway,
    reader,
    backups,
    exporter,
    files: injector.get(FileStorage),
    experiences: injector.get(ExperienceRepository),
    setGateCheck: injector.get(SetGateCheck),
    consumeAgenda: injector.get(ConsumeLegacyAgendaPayload),
    addEntry: injector.get(AddAgendaEntry),
    exportBackup: new ExportBackup(gateway, profiles, hasher, exporter, clock),
    preview: new PreviewImport(reader, gateway, clock),
    apply: new ApplyImport(gateway, profiles, backups, storage, hasher, ids, clock),
    restore: new RestoreBackup(
      backups,
      reader,
      gateway,
      profiles,
      injector.get(DexieMigrationLog),
      hasher,
      ids,
      clock,
    ),
    snapshot: () =>
      snapshotCurrentData({
        gateway,
        profiles,
        backups,
        hasher,
        id: ids.next(),
        now: NOW,
        reason: 'pre-import',
      }),
  };
}
type Env = ReturnType<typeof setup>;

const ITALIA = FIXTURES.exportUnificado.trips[0]!;
const ALL: ExportOptions = { includePersonalData: true, includeAttachments: true };
const DEFAULT: ExportOptions = { includePersonalData: false, includeAttachments: false };

/** Siembra el viaje de Italia del export unificado (6 partidas, 3 entradas, 5 experiencias, 1 foto). */
async function seeded(env: Env): Promise<TripId> {
  const parsed = env.reader.parseFile(
    JSON.stringify({ ...FIXTURES.exportUnificado, trips: [ITALIA] }),
    NOW,
  );
  if (!parsed.ok) throw new Error(parsed.error.code);
  const { trips } = await prepareTrips(
    parsed.value.trips,
    { kind: 'fresh', ids: env.ids },
    () => null,
  );
  const { trips: conformed } = await env.gateway.conform(trips);
  await env.gateway.apply({ put: conformed, delete: [] });
  return conformed[0]!.id as TripId;
}

async function consumeBookings(env: Env, tripId: TripId) {
  const r = await env.setGateCheck.execute({ tripId, check: 'membersConfirmed', value: true });
  if (!r.ok) throw new Error(r.error.code);
}

async function consumeAgenda(env: Env, tripId: TripId) {
  const r = await env.consumeAgenda.execute(tripId);
  if (!r.ok || r.value.status !== 'consumed') throw new Error(JSON.stringify(r));
}

async function addEntry(env: Env, tripId: TripId) {
  const r = await env.addEntry.execute(tripId, {
    date: '2027-06-02',
    time: '10:00',
    type: 'activity',
    title: 'Museo creado en V1',
    location: 'Roma',
    notes: '',
  });
  if (!r.ok) throw new Error(r.error.code);
}

/** Foto sintética (sin PII) en la primera experiencia consumida, como la pondría `SetExperiencePhoto`. */
async function addPhoto(env: Env, tripId: TripId): Promise<number[]> {
  const [experience] = await env.experiences.listByTrip(tripId);
  const blob = syntheticFile('image/jpeg', 256);
  const photo = await env.files.put({
    fileId: env.ids.next() as FileId,
    tripId,
    mimeType: 'image/jpeg',
    blob,
  });
  await env.experiences.save({
    ...experience!,
    photo,
    meta: touch(experience!.meta, NOW as Instant),
  });
  return blobBytes(blob);
}

async function exported(env: Env, options: ExportOptions): Promise<string> {
  const r = await env.exportBackup.execute(options);
  if (!r.ok) throw new Error(r.error.code);
  return env.exporter.files.at(-1)!.content;
}

async function importText(env: Env, text: string, strategy: ImportStrategy = { kind: 'copy' }) {
  const plan = await env.preview.execute({ text, sizeBytes: text.length });
  if (!plan.ok) throw new Error(plan.error.code);
  const applied = await env.apply.execute(plan.value, strategy);
  if (!applied.ok) throw new Error(applied.error.code);
  return { plan: plan.value, applied: applied.value };
}

async function deleteAll(env: Env) {
  const all = await env.gateway.list();
  await env.gateway.apply({ put: [], delete: all.map((t) => t.id) });
}

/** Sin `createdAt`/`updatedAt` del núcleo ni ids: lo que no depende de cuándo ni de cómo se importó. */
/**
 * Forma canónica de un viaje: cada UUID se sustituye por su orden de aparición. Dos exports son
 * iguales salvo ids (una copia los renueva todos, ADR-014) si y solo si sus formas canónicas coinciden.
 */
function canonical(trip: PortableTrip): string {
  const seen = new Map<string, string>();
  return JSON.stringify(trip).replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi,
    (u) => {
      if (!seen.has(u)) seen.set(u, `#${seen.size}`);
      return seen.get(u)!;
    },
  );
}

const tripsIn = (text: string): PortableTrip[] =>
  (JSON.parse(text) as { trips: PortableTrip[] }).trips;

describe('Respaldo v6: lo consumido del payload sale una sola vez (adenda S05 de ADR-005)', () => {
  useBlobSafeStructuredClone();

  it('exporta reservas y agenda de las tablas y el payload solo con lo no consumido', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    await addEntry(env, tripId);

    const [visible] = await env.gateway.exportAll({ activity: 'visible' });
    expect(visible!.v1?.bookings?.items).toHaveLength(6);
    expect(visible!.v1?.bookings?.gate).not.toBeNull();
    expect(visible!.v1?.agenda?.entries).toHaveLength(4);
    expect(visible!.v1?.agenda?.legacyImport).not.toBeNull();
    // Lo consumido ya no sale en el payload; lo que S06 consumirá (pagos), sí.
    expect(visible!.booking.items).toEqual([]);
    expect(visible!.booking.checklist).toEqual([]);
    expect(visible!.booking.payments).toHaveLength(2);
    expect(visible!.agenda).toEqual({ entries: [], meta: {} });
    expect(visible!.legacyConsumed).toBeUndefined();
    expect(countTrip(visible!).bookingItems).toBe(6);
    expect(countTrip(visible!).agendaEntries).toBe(4);

    // El respaldo local completo guarda además el original consumido (inerte, no cuenta).
    const [complete] = await env.gateway.exportAll();
    expect(complete!.legacyConsumed?.booking?.items).toHaveLength(6);
    expect(complete!.legacyConsumed?.agenda?.entries).toHaveLength(3);
    expect(countTrip(complete!).bookingItems).toBe(6);
  });

  it('round-trip export → borrar → import → export da lo mismo, sin duplicados ni reconsumo', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    await addEntry(env, tripId);

    const first = await exported(env, ALL);
    expect(JSON.parse(first).version).toBe(NATIVE_VERSION);
    await deleteAll(env);
    expect(await env.db.bookingItems.count()).toBe(0);
    await importText(env, first);
    const second = await exported(env, ALL);

    const [a] = tripsIn(first);
    const [b] = tripsIn(second);
    expect(countTrip(b!)).toEqual(countTrip(a!));
    // Igual salvo ids; la traza legacy, como conjunto (su orden depende del remapeo).
    const { legacy: la, ...ra } = a!;
    const { legacy: lb, ...rb } = b!;
    expect(canonical(rb as PortableTrip)).toEqual(canonical(ra as PortableTrip));
    expect(Object.values(lb!.idMap).sort()).toEqual(Object.values(la!.idMap).sort());
    expect(await env.db.bookingItems.count()).toBe(6);
    expect(await env.db.agendaEntries.count()).toBe(4);
    // Las features ven sus marcas: abrir Reservas o Agenda no vuelve a consumir.
    const newId = (await env.gateway.list())[0]!.id as TripId;
    const again = await env.consumeAgenda.execute(newId);
    expect(again.ok && again.value.status).toBe('already');
    await consumeBookings(env, newId);
    expect(await env.db.bookingItems.count()).toBe(6);
    expect(await env.db.agendaEntries.count()).toBe(4);

    // Sin ids (la copia los renueva), el contenido es el mismo.
    const shape = (t: PortableTrip) => ({
      items: t.v1!.bookings!.items.map((i) => [i.code, i.data['title'], i.data['status']]),
      entries: t.v1!.agenda!.entries.map((e) => [e.date, e.data['title']]).sort(),
      experiences: t
        .v1!.agenda!.experiences.map((e) => [e.data['rating'], e.data['review']])
        .sort(),
      payments: t.booking.payments.length,
      photos: t.v1!.agenda!.experiences.filter((e) => e.photo).length,
    });
    expect(shape(b!)).toEqual(shape(a!));
  });

  it('restaurar un respaldo local (mismos ids) devuelve exactamente el mismo estado y las fotos', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    const bytes = await addPhoto(env, tripId);
    const before = await env.gateway.exportAll();
    const photo = before[0]!.v1!.agenda!.experiences.find((e) => e.photo)!.photo!;

    const backupId = await env.snapshot();
    await addEntry(env, tripId);
    const restored = await env.restore.execute(backupId, { confirmed: true });
    expect(restored.ok).toBe(true);

    const after = await env.gateway.exportAll();
    expect(after).toEqual(before);
    expect(await blobBytes((await env.files.get(photo.fileId as FileId))!)).toEqual(bytes);
    const again = await env.consumeAgenda.execute(tripId);
    expect(again.ok && again.value.status).toBe('already');
    // M3 con el registro real: el MigrationRecord de agenda (mismo instante que el snapshot) entra en la
    // lista de revocación, pero se conserva porque el snapshot lo restaura.
    expect(restored.ok && restored.value.revokedMigrations).toBeGreaterThan(0);
    expect(await env.db.migrations.count()).toBe(1);
  });

  it('todo o nada: si una sección nativa falla dentro de la transacción, no queda nada a medias', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    await addPhoto(env, tripId);
    const before = await env.gateway.exportAll();
    const counts = async () => ({
      trips: await env.db.trips.count(),
      payloads: await env.db.legacyPayloads.count(),
      items: await env.db.bookingItems.count(),
      entries: await env.db.agendaEntries.count(),
      files: await env.db.files.count(),
      migrations: await env.db.migrations.count(),
    });
    const stored = await counts();
    // Sin pasar por `conform`: una entrada no válida hace lanzar a RestoreTripAgenda dentro de `apply`,
    // después de borrar el viaje, escribir el payload, las partidas y las fotos.
    const trip = before[0]!;
    const agenda = trip.v1!.agenda!;
    const broken: PortableTrip = {
      ...trip,
      v1: {
        ...trip.v1!,
        agenda: { ...agenda, entries: [{ ...agenda.entries[0]!, date: 'no-es-fecha' }] },
      },
    };
    await expect(env.gateway.apply({ put: [broken], delete: [] })).rejects.toThrow();
    expect(await counts()).toEqual(stored);
    expect(await env.gateway.exportAll()).toEqual(before);
  });

  it('payload a medio consumir: reservas sí y agenda no, y al revés', async () => {
    for (const consumed of ['bookings', 'agenda'] as const) {
      const env = setup();
      const tripId = await seeded(env);
      if (consumed === 'bookings') await consumeBookings(env, tripId);
      else await consumeAgenda(env, tripId);

      const text = await exported(env, ALL);
      const [trip] = tripsIn(text);
      if (consumed === 'bookings') {
        expect(trip!.v1!.agenda).toBeNull();
        expect(trip!.booking.items).toEqual([]);
        expect(trip!.agenda.entries).toHaveLength(3);
      } else {
        expect(trip!.v1!.bookings).toBeNull();
        expect(trip!.booking.items).toHaveLength(6);
        expect(trip!.agenda.entries).toEqual([]);
      }
      await deleteAll(env);
      await importText(env, text);
      const newId = (await env.gateway.list())[0]!.id as TripId;
      // La parte pendiente se consume entonces una vez; la consumida, nunca más.
      await consumeBookings(env, newId);
      const agenda = await env.consumeAgenda.execute(newId);
      expect(agenda.ok && agenda.value.status).toBe(
        consumed === 'bookings' ? 'consumed' : 'already',
      );
      expect(await env.db.bookingItems.count()).toBe(6);
      expect(await env.db.agendaEntries.count()).toBe(3);
      const [after] = await env.gateway.exportAll({ activity: 'visible' });
      expect(countTrip(after!).bookingItems).toBe(6);
      expect(countTrip(after!).agendaEntries).toBe(3);
    }
  });

  it('reimportar el mismo archivo dos veces: con reemplazo deja el mismo estado; como copia, otra copia completa', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    const text = await exported(env, ALL);

    await importText(env, text, { kind: 'replace-all', confirmed: true });
    const once = await env.gateway.exportAll({ activity: 'visible' });
    await importText(env, text, { kind: 'replace-all', confirmed: true });
    const twice = await env.gateway.exportAll({ activity: 'visible' });
    expect(twice).toHaveLength(1);
    expect(twice.map(countTrip)).toEqual(once.map(countTrip));
    expect(await env.db.bookingItems.count()).toBe(6);

    // «Reemplazar coincidentes» dos veces: el mismo viaje (mismo id V1), igual salvo los ids internos.
    const replaceMatching = async () => {
      const plan = await env.preview.execute({ text, sizeBytes: text.length });
      if (!plan.ok) throw new Error(plan.error.code);
      const sourceIds = plan.value.candidates.map((c) => c.sourceId);
      const r = await env.apply.execute(plan.value, { kind: 'replace-matching', sourceIds });
      if (!r.ok) throw new Error(r.error.code);
      return (await env.gateway.exportAll({ activity: 'visible' }))[0]!;
    };
    const firstReplace = await replaceMatching();
    const secondReplace = await replaceMatching();
    expect(secondReplace.id).toBe(firstReplace.id);
    const withoutTrace = (t: PortableTrip) => canonical({ ...t, legacy: undefined });
    expect(withoutTrace(secondReplace)).toEqual(withoutTrace(firstReplace));
    expect(await env.db.bookingItems.count()).toBe(6);

    await importText(env, text);
    await importText(env, text);
    const copies = await env.gateway.exportAll({ activity: 'visible' });
    expect(copies).toHaveLength(3);
    expect(await env.db.bookingItems.count()).toBe(18);
    for (const copy of copies) {
      expect(countTrip(copy).bookingItems).toBe(6);
      // Las claves de generación apuntan a las paradas de **su** viaje, nunca a las de otro.
      const stops = new Set(copy.routes.flatMap((r) => r.pinnedCities.map((s) => s.id)));
      for (const item of copy.v1!.bookings!.items) {
        if (item.data['routeStopRef'])
          expect(stops.has(String(item.data['routeStopRef']))).toBe(true);
      }
    }
    const itemIds = copies.flatMap((t) => t.v1!.bookings!.items.map((i) => i.id));
    expect(new Set(itemIds).size).toBe(itemIds.length);
  });

  it('sin opciones, el archivo no lleva localizadores ni fotos de V1 (D-07, D-27) y lo avisa', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    await addPhoto(env, tripId);
    const r = await env.exportBackup.execute(DEFAULT);
    if (!r.ok) throw new Error(r.error.code);
    const [trip] = tripsIn(env.exporter.files.at(-1)!.content);
    expect(trip!.v1!.bookings!.items.every((i) => i.code === '')).toBe(true);
    expect(trip!.v1!.agenda!.experiences.every((e) => e.photo === null && !e.photoData)).toBe(true);
    expect(r.value.excluded.attachments).toBeGreaterThan(0);
  });

  it('D-46: con «incluir adjuntos» la foto de V1 va incrustada y vuelve a FileStorage al importar', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeAgenda(env, tripId);
    const bytes = await addPhoto(env, tripId);
    const [before] = await env.gateway.exportAll();
    const ref = before!.v1!.agenda!.experiences.find((e) => e.photo)!.photo!;

    const text = await exported(env, ALL);
    expect(
      tripsIn(text)[0]!.v1!.agenda!.experiences.some((e) => e.photoData?.startsWith('data:image/')),
    ).toBe(true);
    await deleteAll(env);
    expect(await env.db.files.count()).toBe(0);
    await importText(env, text);

    const [after] = await env.gateway.exportAll();
    const photo = after!.v1!.agenda!.experiences.find((e) => e.photo)!.photo!;
    expect(photo.fileId).not.toBe(ref.fileId);
    expect(await blobBytes((await env.files.get(photo.fileId as FileId))!)).toEqual(bytes);
  });

  it('D-46: una foto que supera el tope no se importa (aviso) y el resto sí', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeAgenda(env, tripId);
    await consumeBookings(env, tripId);
    const file = JSON.parse(await exported(env, ALL)) as { trips: PortableTrip[] };
    const huge = `data:image/jpeg;base64,/9j/4A${'A'.repeat(Math.ceil(((MAX_IMAGE_BYTES + 1024) * 4) / 3))}`;
    const trip = file.trips[0]!;
    const experiences = trip.v1!.agenda!.experiences.map((e, i) =>
      i === 0
        ? {
            ...e,
            photo: e.photo ?? { fileId: 'x', mimeType: 'image/jpeg', sizeBytes: 1 },
            photoData: huge,
          }
        : e,
    );
    const text = JSON.stringify({
      ...file,
      trips: [{ ...trip, v1: { ...trip.v1, agenda: { ...trip.v1!.agenda, experiences } } }],
    });

    const { plan, applied } = await importText(env, text);
    expect(plan.candidates).toHaveLength(1);
    expect(applied.warnings.map((w) => w.code)).toContain('ATTACHMENT_DROPPED');
    const imported = (await env.gateway.exportAll()).find((t) => t.id === applied.written[0])!;
    expect(countTrip(imported).bookingItems).toBe(6);
    expect(imported.v1!.agenda!.experiences).toHaveLength(experiences.length);
    expect(imported.v1!.agenda!.experiences[0]!.photo).toBeNull();
  }, 15_000);

  it('una referencia sin blob en el dispositivo se quita con aviso, sin abortar', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeAgenda(env, tripId);
    const text = await exported(env, { includePersonalData: true, includeAttachments: false });
    const file = JSON.parse(text) as { trips: PortableTrip[] };
    const trip = file.trips[0]!;
    const experiences = trip.v1!.agenda!.experiences.map((e, i) =>
      i === 0
        ? {
            ...e,
            photo: {
              fileId: '00000000-0000-4000-8000-000000000999',
              mimeType: 'image/jpeg',
              sizeBytes: 64,
            },
          }
        : e,
    );
    const tampered = JSON.stringify({
      ...file,
      trips: [{ ...trip, v1: { ...trip.v1, agenda: { ...trip.v1!.agenda, experiences } } }],
    });
    const { applied } = await importText(env, tampered);
    expect(applied.warnings.map((w) => w.code)).toContain('ATTACHMENT_DROPPED');
  });

  it('lee un respaldo v5 previo: todo va al payload y cada feature lo consume una vez', async () => {
    const env = setup();
    await seeded(env);
    const v6 = JSON.parse(await exported(env, ALL)) as Record<string, unknown>;
    expect((v6['trips'] as PortableTrip[])[0]!.v1).toBeUndefined();
    const v5 = JSON.stringify({ ...v6, version: 5 });
    await deleteAll(env);
    const { plan } = await importText(env, v5);
    expect(plan.format).toBe('native-v5');
    const newId = (await env.gateway.list())[0]!.id as TripId;
    await consumeBookings(env, newId);
    await consumeAgenda(env, newId);
    expect(await env.db.bookingItems.count()).toBe(6);
    expect(await env.db.agendaEntries.count()).toBe(3);
  });

  it('un registro nativo no válido se omite con aviso y no aborta la importación', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    const file = JSON.parse(await exported(env, ALL)) as { trips: PortableTrip[] };
    const trip = file.trips[0]!;
    const items = trip.v1!.bookings!.items.map((item, i) =>
      i === 0 ? { ...item, data: { ...item.data, status: 'inventado' } } : item,
    );
    const text = JSON.stringify({
      ...file,
      trips: [{ ...trip, v1: { ...trip.v1, bookings: { ...trip.v1!.bookings, items } } }],
    });
    const { applied } = await importText(env, text);
    expect(applied.warnings.map((w) => w.code)).toContain('INVALID_RECORD_SKIPPED');
    expect(await env.db.bookingItems.count()).toBe(6 + 5);
  });
});

describe('Contratos ExportTrip*/RestoreTrip* de bookings y agenda (Dexie)', () => {
  useBlobSafeStructuredClone();

  it('export → borrar → restore da los mismos registros, con versión 1 y la marca', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await consumeAgenda(env, tripId);
    await addEntry(env, tripId);
    const bookings = (await env.injector.get(ExportTripBookings).execute(tripId))!;
    const agenda = (await env.injector.get(ExportTripAgenda).execute(tripId))!;
    expect(bookings.items).toHaveLength(6);
    expect(agenda.legacyImport).not.toBeNull();

    await env.injector.get(RemoveTripAgenda).execute(tripId);
    await env.injector.get(RemoveTripBookings).execute(tripId);
    expect(await env.injector.get(ExportTripBookings).execute(tripId)).toBeNull();
    const other = tripId;
    await env.injector.get(RestoreTripBookings).execute(other, bookings);
    await env.injector.get(RestoreTripAgenda).execute(other, agenda);
    expect(await env.injector.get(ExportTripBookings).execute(other)).toEqual(bookings);
    expect(await env.injector.get(ExportTripAgenda).execute(other)).toEqual(agenda);
    const rows = await env.db.bookingItems.where('tripId').equals(other).toArray();
    expect(rows.every((r) => r.version === 1)).toBe(true);
    const consumed = await env.consumeAgenda.execute(other);
    expect(consumed.ok && consumed.value.status).toBe('already');
  });

  it('un viaje sin datos exporta null; un esquema desconocido se descarta entero y restaurar lanza', async () => {
    const env = setup();
    const tripId = await seeded(env);
    expect(await env.injector.get(ExportTripBookings).execute(tripId)).toBeNull();
    expect(await env.injector.get(ExportTripAgenda).execute(tripId)).toBeNull();
    const restore = env.injector.get(RestoreTripBookings);
    const future = { schema: 99, gate: null, items: [{ id: 'x' } as never] };
    expect(restore.conform(tripId, future)).toEqual({ data: null, skipped: 1 });
    await expect(restore.execute(tripId, future)).rejects.toThrow();
    expect(await env.db.bookingItems.count()).toBe(0);
  });
});
