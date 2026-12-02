import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { provideAgendaFeature } from '@/features/agenda/agenda.providers';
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
import type { ExportOptions } from '@/features/data-portability/domain/backup-format';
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
import { DuplicateTrip } from '@/features/trips/application/duplicate-trip.use-case';
import { GetTripQuery } from '@/features/trips/application/get-trip.query';
import { SetTripCover } from '@/features/trips/application/set-trip-cover.use-case';
import { TripRepository } from '@/features/trips/application/trip-repository';
import { UpdateTripDefinition } from '@/features/trips/application/update-trip-definition.use-case';
import { toDefinitionInput } from '@/features/trips/domain/trip-definition';
import { provideTripsFeature } from '@/features/trips/trips.providers';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { useBlobSafeStructuredClone } from '@/shared/infrastructure/files/testing/blob-safe-clone';
import { blobBytes, syntheticFile } from '@/shared/infrastructure/files/testing/synthetic-files';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';

/**
 * Deudas de datos de S05 (segunda opinión de cierre, `s05-cierre-resolucion.md`), sobre IndexedDB
 * (fake-indexeddb) con los adaptadores reales de cada feature:
 * - M2: la portada de V1 entra en el respaldo v6 con el patrón de D-46.
 * - `DuplicateTrip` copia el payload legacy pendiente sin consumir.
 * - m8: sin cuota para los adjuntos incrustados, se puede importar sin adjuntos.
 */
let n = 0;
/** Posterior a las fechas del fixture (2027): editar el viaje no deja `updatedAt` antes de `createdAt`. */
const LATER = '2028-01-15T10:00:00.000Z';
function setup() {
  const clock = new FixedClock(LATER);
  const db = new TravelerDb(`s06-deudas-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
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
    gateway,
    exporter,
    files: injector.get(FileStorage),
    getTrip: injector.get(GetTripQuery),
    // SetTripCover se compone en el formulario M02; `execute` no usa el compresor.
    setCover: new SetTripCover(
      injector.get(TripRepository),
      injector.get(FileStorage),
      {} as ImageCompressor,
      injector.get(IdGenerator),
      clock,
      injector.get(TransactionRunner),
    ),
    duplicate: injector.get(DuplicateTrip),
    updateDefinition: injector.get(UpdateTripDefinition),
    setGateCheck: injector.get(SetGateCheck),
    consumeAgenda: injector.get(ConsumeLegacyAgendaPayload),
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
    backups,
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
    reader,
  };
}
type Env = ReturnType<typeof setup>;

const ITALIA = FIXTURES.exportUnificado.trips[0]!;
const ALL: ExportOptions = { includePersonalData: true, includeAttachments: true };
const NO_ATTACHMENTS: ExportOptions = { includePersonalData: true, includeAttachments: false };

/** Siembra el viaje de Italia del export unificado (6 partidas, 3 entradas, 5 experiencias, 2 pagos). */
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

/** Portada V1 sintética (sin PII), guardada como lo hace el formulario M02. */
async function addCover(env: Env, tripId: TripId, size = 512): Promise<number[]> {
  const trip = await env.getTrip.execute(tripId);
  const blob = syntheticFile('image/jpeg', size);
  const r = await env.setCover.execute({
    tripId,
    expectedVersion: trip!.meta.version,
    cover: blob,
  });
  if (!r.ok) throw new Error(r.error.code);
  return blobBytes(blob);
}

async function coverBytes(env: Env, tripId: TripId): Promise<number[] | null> {
  const trip = await env.getTrip.execute(tripId);
  const cover = trip?.definition.cover;
  if (!cover) return null;
  const blob = await env.files.get(cover.fileId);
  return blob ? blobBytes(blob) : null;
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

const tripsIn = (text: string): PortableTrip[] =>
  (JSON.parse(text) as { trips: PortableTrip[] }).trips;

describe('M2: la portada de V1 en el respaldo v6 (patrón de D-46)', () => {
  useBlobSafeStructuredClone();

  it('con «incluir adjuntos» va incrustada; sin la casilla no va y cuenta como excluida', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);

    const [withCover] = tripsIn(await exported(env, ALL));
    expect(withCover!.v1?.cover).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: 512 });
    expect(withCover!.v1?.coverData?.startsWith('data:image/jpeg;base64,')).toBe(true);

    const r = await env.exportBackup.execute(NO_ATTACHMENTS);
    if (!r.ok) throw new Error(r.error.code);
    const [without] = tripsIn(env.exporter.files.at(-1)!.content);
    expect(without!.v1?.cover ?? null).toBeNull();
    expect(without!.v1?.coverData).toBeUndefined();
    expect(r.value.excluded.attachments).toBeGreaterThanOrEqual(1);
    expect(countTrip(withCover!).attachments - countTrip(without!).attachments).toBeGreaterThan(0);
  });

  it('round-trip: export → borrar todo → import deja la misma portada (otro fileId)', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const bytes = await addCover(env, tripId);
    const before = (await env.getTrip.execute(tripId))!.definition.cover!;

    const text = await exported(env, ALL);
    await deleteAll(env);
    expect(await env.db.files.count()).toBe(0);
    const { applied } = await importText(env, text);

    const newId = applied.written[0] as TripId;
    const after = (await env.getTrip.execute(newId))!.definition.cover!;
    expect(after.fileId).not.toBe(before.fileId);
    expect(after.mimeType).toBe('image/jpeg');
    expect(await coverBytes(env, newId)).toEqual(bytes);
    // Exportar de nuevo da el mismo recuento de adjuntos: la verificación posterior lo comprueba.
    const [again] = tripsIn(await exported(env, ALL));
    expect(again!.v1?.coverData).toBe(tripsIn(text)[0]!.v1?.coverData);
  });

  it('el snapshot local lleva solo la referencia y restaurarlo devuelve la portada', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const bytes = await addCover(env, tripId);

    const backupId = await env.snapshot();
    const stored = await env.backups.get(backupId);
    const [snap] = tripsIn(stored!.payload);
    expect(snap!.v1?.cover).toBeTruthy();
    expect(snap!.v1?.coverData).toBeUndefined();

    const before = (await env.getTrip.execute(tripId))!;
    // Un cambio posterior que no toca la portada: antes de M2, restaurar la perdía (DeleteTrip borra
    // `files` y el viaje restaurado venía sin `cover`).
    const edited = await env.updateDefinition.execute({
      tripId,
      expectedVersion: before.meta.version,
      definition: { ...toDefinitionInput(before.definition), title: 'Otro título' },
    });
    expect(edited.ok).toBe(true);
    const restored = await env.restore.execute(backupId, { confirmed: true });
    expect(restored.ok).toBe(true);
    const after = (await env.getTrip.execute(tripId))!;
    expect(after.definition.title).toBe(before.definition.title);
    expect(after.definition.cover).toEqual(before.definition.cover);
    expect(await coverBytes(env, tripId)).toEqual(bytes);
    expect(await env.db.files.where('tripId').equals(tripId).count()).toBe(1);
  });

  it('un snapshot cuya portada se cambió después la restaura sin ella (solo lleva la referencia)', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    const backupId = await env.snapshot();
    await addCover(env, tripId, 1024); // SetTripCover borra el blob anterior
    const restored = await env.restore.execute(backupId, { confirmed: true });
    expect(restored.ok && restored.value.warnings).toContainEqual(
      expect.objectContaining({
        code: 'ATTACHMENT_DROPPED',
        detail: 'v1.cover:FILE_NOT_ON_DEVICE',
      }),
    );
    expect((await env.getTrip.execute(tripId))!.definition.cover).toBeNull();
  });

  it('«reemplazar coincidentes» con un respaldo con adjuntos conserva la portada del mismo viaje', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const bytes = await addCover(env, tripId);
    const text = await exported(env, ALL);
    const plan = await env.preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    const sourceIds = plan.value.candidates.map((c) => c.sourceId);
    const r = await env.apply.execute(plan.value, { kind: 'replace-matching', sourceIds });
    if (!r.ok) throw new Error(r.error.code);
    expect(r.value.written).toEqual([tripId]);
    expect(await coverBytes(env, tripId)).toEqual(bytes);
    expect(await env.db.files.where('tripId').equals(tripId).count()).toBe(1);
  });

  it('límite (MA-1): el snapshot previo a reemplazar solo lleva la referencia; restaurarlo avisa de la portada perdida', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    // Un archivo sin adjuntos: reemplazar borra el viaje con su blob (DeleteTrip) y lo importa sin portada.
    const text = await exported(env, NO_ATTACHMENTS);
    const { applied } = await importText(env, text, { kind: 'replace-all', confirmed: true });
    expect(applied.backupId).not.toBeNull();
    const restored = await env.restore.execute(applied.backupId!, { confirmed: true });
    expect(restored.ok).toBe(true);
    // D-46: los snapshots no incrustan adjuntos; el blob ya no existe y se avisa, sin abortar.
    expect(restored.ok && restored.value.warnings.map((w) => w.detail)).toContain(
      'v1.cover:FILE_NOT_ON_DEVICE',
    );
    expect((await env.getTrip.execute(tripId))!.definition.cover).toBeNull();
  });

  it('reemplazar el viaje con un respaldo con adjuntos no pierde la portada', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const bytes = await addCover(env, tripId);
    const text = await exported(env, ALL);

    await importText(env, text, { kind: 'replace-all', confirmed: true });
    const [only] = await env.gateway.list();
    expect(await coverBytes(env, only!.id as TripId)).toEqual(bytes);
    // Sin fugas: solo queda el binario de la portada vigente.
    expect(await env.db.files.where('tripId').equals(only!.id).count()).toBe(1);
  });

  it('una portada incrustada que supera el tope (D-27) se omite con aviso y el viaje se importa', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    const file = JSON.parse(await exported(env, ALL)) as { trips: PortableTrip[] };
    const trip = file.trips[0]!;
    const huge = `data:image/jpeg;base64,/9j/4A${'A'.repeat(Math.ceil(((MAX_IMAGE_BYTES + 1024) * 4) / 3))}`;
    const text = JSON.stringify({
      ...file,
      trips: [{ ...trip, v1: { ...trip.v1, coverData: huge } }],
    });

    const { applied } = await importText(env, text);
    expect(applied.warnings).toContainEqual(
      expect.objectContaining({
        code: 'ATTACHMENT_DROPPED',
        detail: 'v1.cover:ATTACHMENT_TOO_LARGE',
      }),
    );
    const newId = applied.written[0] as TripId;
    expect((await env.getTrip.execute(newId))!.definition.cover).toBeNull();
    expect(
      countTrip((await env.gateway.exportAll()).find((t) => t.id === newId)!).bookingItems,
    ).toBe(6);
  }, 15_000);

  it('una referencia sin blob en el dispositivo (copia de un archivo sin datos) se quita con aviso', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    const file = JSON.parse(await exported(env, ALL)) as { trips: PortableTrip[] };
    const trip = file.trips[0]!;
    const { coverData: _drop, ...v1 } = trip.v1!;
    void _drop;
    const text = JSON.stringify({ ...file, trips: [{ ...trip, v1 }] });

    const { applied } = await importText(env, text);
    expect(applied.warnings).toContainEqual(
      expect.objectContaining({
        code: 'ATTACHMENT_DROPPED',
        detail: 'v1.cover:FILE_NOT_ON_DEVICE',
      }),
    );
    expect((await env.getTrip.execute(applied.written[0] as TripId))!.definition.cover).toBeNull();
    // El original conserva la suya.
    expect(await coverBytes(env, tripId)).not.toBeNull();
    expect(
      await env.files.get((await env.getTrip.execute(tripId))!.definition.cover!.fileId as FileId),
    ).not.toBeNull();
  });
});

async function consumeBookings(env: Env, tripId: TripId) {
  const r = await env.setGateCheck.execute({ tripId, check: 'membersConfirmed', value: true });
  if (!r.ok) throw new Error(r.error.code);
}

async function duplicate(env: Env, tripId: TripId): Promise<TripId> {
  const r = await env.duplicate.execute(tripId);
  if (!r.ok) throw new Error(r.error.code);
  return r.value.id;
}

const visible = async (env: Env, tripId: TripId) =>
  (await env.gateway.exportAll({ activity: 'visible' })).find((t) => t.id === tripId)!;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

describe('DuplicateTrip copia el payload legacy pendiente (deuda de S05)', () => {
  useBlobSafeStructuredClone();

  it('sin nada consumido: la copia conserva agenda, pagos, fondo y subgrupos, con sus propios ids', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const original = await visible(env, tripId);
    const copyId = await duplicate(env, tripId);
    const copy = await visible(env, copyId);

    // Reservas: DuplicateTrip ya las materializa en la copia (con su puerta); no se duplican.
    expect(countTrip(copy).bookingItems).toBe(countTrip(original).bookingItems);
    expect(copy.booking.items).toEqual([]);
    // Agenda sin consumir y lo que consumirá finance (en bruto).
    expect(copy.agenda.entries).toHaveLength(original.agenda.entries.length);
    expect(Object.keys(copy.agenda.meta)).toHaveLength(Object.keys(original.agenda.meta).length);
    expect(copy.booking.payments).toHaveLength(original.booking.payments.length);
    expect(copy.booking.fund).toEqual(
      expect.objectContaining({ closed: original.booking.fund.closed }),
    );
    expect(copy.booking.fund.contributions).toHaveLength(
      original.booking.fund.contributions.length,
    );
    expect(copy.booking.subgroups).toHaveLength(original.booking.subgroups.length);

    // Ningún id del viaje original (integrantes, paradas, el propio viaje) queda en el payload de la
    // copia: todo apunta a la copia.
    const originalIds = new Set([
      original.id,
      ...original.tripMeta.travelers.map((t) => t.id),
      ...original.routes.flatMap((r) => r.pinnedCities.map((s) => s.id)),
    ]);
    const payload = JSON.stringify({
      booking: copy.booking,
      agenda: copy.agenda,
      legacy: copy.legacy,
    });
    expect((payload.match(UUID) ?? []).filter((id) => originalIds.has(id))).toEqual([]);
    const copyMembers = new Set(copy.tripMeta.travelers.map((t) => t.id));
    for (const p of copy.booking.payments) {
      for (const ref of [p.fromId, p.toId]) {
        if (ref !== '' && ref !== '__fund__') expect(copyMembers.has(ref)).toBe(true);
      }
    }
  });

  it('abrir la Agenda de la copia consume su agenda una vez, igual que el original', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const copyId = await duplicate(env, tripId);

    const bkKeys = Object.keys((await visible(env, copyId)).agenda.meta).filter((k) =>
      k.startsWith('bk_'),
    ).length;
    expect(bkKeys).toBeGreaterThan(0);
    const fromCopy = await env.consumeAgenda.execute(copyId);
    const fromOriginal = await env.consumeAgenda.execute(tripId);
    expect(fromCopy.ok && fromCopy.value.status).toBe('consumed');
    expect(fromOriginal.ok && fromOriginal.value.status).toBe('consumed');
    const counts = (r: typeof fromCopy) =>
      r.ok && r.value.status === 'consumed' ? r.value.counts : null;
    expect(counts(fromCopy)!['entries']).toBe(counts(fromOriginal)!['entries']);
    expect(counts(fromCopy)!['experiences']).toBe(counts(fromOriginal)!['experiences']);
    // Límite conocido (deuda de bookings/agenda, adenda S06 de ADR-005): las claves `bk_<partida legacy>`
    // no casan en la copia, porque CopyTripBookings no hereda el `legacyId` de las partidas. En el
    // original todas casan; en la copia, ninguna: exactamente esas quedan sin resolver.
    expect(counts(fromCopy)!['unresolved']! - counts(fromOriginal)!['unresolved']!).toBe(bkKeys);
    expect(await env.db.agendaEntries.where('tripId').equals(copyId).count()).toBe(
      counts(fromOriginal)!['entries'],
    );
    const again = await env.consumeAgenda.execute(copyId);
    expect(again.ok && again.value.status).toBe('already');
  });

  it('payload a medio consumir (reservas y agenda sí, pagos no): la copia no duplica lo consumido', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await env.consumeAgenda.execute(tripId);
    const original = await visible(env, tripId);
    const entries = await env.db.agendaEntries.where('tripId').equals(tripId).count();

    const copyId = await duplicate(env, tripId);
    const copy = await visible(env, copyId);
    expect(copy.agenda).toEqual({ entries: [], meta: {} });
    expect(copy.booking.items).toEqual([]);
    expect(copy.booking.payments).toHaveLength(original.booking.payments.length);
    expect(countTrip(copy).agendaEntries).toBe(countTrip(original).agendaEntries);
    expect(countTrip(copy).bookingItems).toBe(countTrip(original).bookingItems);

    // La copia no tiene registro de consumo ni nada que consumir: abrir Agenda no duplica.
    const opened = await env.consumeAgenda.execute(copyId);
    expect(opened.ok && opened.value.status).toBe('none');
    expect(await env.db.agendaEntries.where('tripId').equals(copyId).count()).toBe(entries);
    await consumeBookings(env, copyId);
    expect(await env.db.bookingItems.where('tripId').equals(copyId).count()).toBe(
      countTrip(original).bookingItems,
    );
  });

  it('borrar el original no toca el payload de la copia; un viaje sin payload se copia sin él', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const copyId = await duplicate(env, tripId);
    const before = await visible(env, copyId);
    await env.gateway.apply({ put: [], delete: [tripId] });
    expect(await visible(env, copyId)).toEqual(before);
    expect(await env.db.legacyPayloads.count()).toBe(1);

    const copyOfCopy = await duplicate(env, copyId);
    expect(await env.db.legacyPayloads.count()).toBe(2);
    await env.gateway.apply({ put: [], delete: [copyId] });
    await env.db.legacyPayloads.clear();
    await duplicate(env, copyOfCopy);
    expect(await env.db.legacyPayloads.count()).toBe(0);
  });

  it('la traza de la copia lleva su id: no casa con el original y sí consigo misma al reimportar', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const copyId = await duplicate(env, tripId);
    const original = await visible(env, tripId);
    const copy = await visible(env, copyId);
    expect(original.legacy?.id).toBeTruthy();
    expect(copy.legacy?.id).toBe(copyId);
    expect(Object.values(copy.legacy?.idMap ?? {}).sort()).toEqual(
      Object.values(original.legacy!.idMap).sort(),
    );

    const text = await exported(env, ALL);
    const plan = await env.preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    const conflicts = new Map(plan.value.candidates.map((c) => [c.sourceId, c.conflict]));
    expect(conflicts.get(copyId)).toMatchObject({ existingTripId: copyId });
    expect(conflicts.get(tripId)).toBeTruthy();
  });

  it('original y copia no comparten ids propios del payload (pagos, aportes, subgrupos, entradas)', async () => {
    const env = setup();
    const tripId = await seeded(env);
    const copyId = await duplicate(env, tripId);
    const own = (t: PortableTrip) => [
      ...t.booking.payments.map((p) => p.id),
      ...t.booking.fund.contributions.map((c) => c.id),
      ...t.booking.subgroups.map((g) => g.id),
      ...t.agenda.entries.map((e) => e.id),
    ];
    const a = own(await visible(env, tripId));
    const b = own(await visible(env, copyId));
    expect(a.length).toBeGreaterThan(0);
    expect(b).toHaveLength(a.length);
    expect(b.filter((id) => a.includes(id))).toEqual([]);
  });
});

describe('m8: sin cuota para los adjuntos incrustados, se puede importar sin adjuntos', () => {
  useBlobSafeStructuredClone();

  const quota = () => Object.assign(new Error('sin cuota'), { code: 'FILE_QUOTA_EXCEEDED' });

  it('la falta de cuota no escribe nada y lo dice; «importar sin adjuntos» importa el resto', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await consumeBookings(env, tripId);
    await env.consumeAgenda.execute(tripId);
    await addCover(env, tripId);
    const text = await exported(env, ALL);
    await deleteAll(env);

    const plan = await env.preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    expect(plan.value.totals.attachments).toBeGreaterThan(0);
    const put = vi.spyOn(env.files, 'put').mockRejectedValue(quota());
    const failed = await env.apply.execute(plan.value, { kind: 'copy' });
    expect(!failed.ok && failed.error.code).toBe('IMPORT_QUOTA_EXCEEDED');
    expect(await env.gateway.list()).toEqual([]);
    expect(await env.db.bookingItems.count()).toBe(0);
    expect(put).toHaveBeenCalled();
    put.mockClear();

    const retried = await env.apply.execute(plan.value, { kind: 'copy' }, { attachments: 'omit' });
    if (!retried.ok) throw new Error(retried.error.code);
    expect(put).not.toHaveBeenCalled();
    expect(retried.value.attachmentsOmitted).toBe(plan.value.totals.attachments);
    const [imported] = await env.gateway.exportAll();
    expect(countTrip(imported!).attachments).toBe(0);
    expect(countTrip(imported!).bookingItems).toBe(plan.value.totals.bookingItems);
    expect(countTrip(imported!).agendaEntries).toBe(plan.value.totals.agendaEntries);
    expect((await env.getTrip.execute(imported!.id as TripId))!.definition.cover).toBeNull();
    expect(await env.db.files.count()).toBe(0);
  });

  it('un QuotaExceededError envuelto por Dexie (`inner`, como al confirmar) también es IMPORT_QUOTA_EXCEEDED', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    const text = await exported(env, ALL);
    const plan = await env.preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    const inner = Object.assign(new Error('q'), { name: 'QuotaExceededError' });
    vi.spyOn(env.files, 'put').mockRejectedValue(
      Object.assign(new Error('abort'), { name: 'AbortError', inner }),
    );
    const failed = await env.apply.execute(plan.value, { kind: 'copy' });
    expect(!failed.ok && failed.error.code).toBe('IMPORT_QUOTA_EXCEEDED');
  });

  it('cualquier otro fallo de escritura sigue siendo IMPORT_NOT_PERSISTED', async () => {
    const env = setup();
    const tripId = await seeded(env);
    await addCover(env, tripId);
    const text = await exported(env, ALL);
    const plan = await env.preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    vi.spyOn(env.files, 'put').mockRejectedValue(new Error('otro'));
    const failed = await env.apply.execute(plan.value, { kind: 'copy' });
    expect(!failed.ok && failed.error.code).toBe('IMPORT_NOT_PERSISTED');
  });
});
