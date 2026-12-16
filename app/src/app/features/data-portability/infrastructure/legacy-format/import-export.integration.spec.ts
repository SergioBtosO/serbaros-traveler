import { isUuid } from '@/shared/kernel/domain/id';
import { MAX_IMPORT_BYTES } from '../../domain/import-limits';
import type { ImportPlan } from '../../domain/import-plan';
import { omitKey, PERSONAL_DATA_FIELDS, type PortableTrip } from '../../domain/portable-trip';
import { FIXTURES, raw } from '../../testing/legacy-fixtures';
import { portabilityHarness as harness } from '../../testing/portability-harness';
import { JsonLegacyFormatReader } from './json-legacy-format-reader';

const portabilityHarness = (
  ...args: Parameters<typeof harness> extends [unknown, ...infer R] ? R : never
) => harness(new JsonLegacyFormatReader(), ...args);
import { LEGACY_KEYS } from '../../application/legacy-storage-reader';
import type { ImportFile } from '../../application/preview-import.use-case';

/** Vista mutable de un fixture para provocar casos concretos. */
type MutableTrip = Record<string, Record<string, unknown> & { title?: string }>;

const file = (value: unknown): ImportFile => {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return { text, sizeBytes: text.length };
};

async function planFor(
  h: ReturnType<typeof portabilityHarness>,
  value: unknown,
): Promise<ImportPlan> {
  const result = await h.preview.execute(file(value));
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

/** Siembra V1 con los viajes del export unificado importados como copia. */
async function seeded() {
  const h = portabilityHarness();
  const plan = await planFor(h, FIXTURES.exportUnificado);
  const applied = await h.apply.execute(plan, { kind: 'copy' });
  if (!applied.ok) throw new Error(applied.error.code);
  return { h, firstIds: applied.value.written };
}

describe('PreviewImport (TV1-024, ADR-014)', () => {
  it('muestra recuentos y no escribe nada', async () => {
    const h = portabilityHarness();
    const plan = await planFor(h, FIXTURES.exportUnificado);
    expect(plan.format).toBe('unified-export-v4');
    expect(plan.candidates.map((c) => c.title)).toEqual(
      FIXTURES.exportUnificado.trips.map((t) => t.tripMeta.title),
    );
    expect(plan.totals.members).toBeGreaterThan(0);
    expect(plan.hasConflicts).toBe(false);
    expect(h.gateway.applyCalls).toBe(0);
  });

  it('rechaza archivos de más de 50 MB antes de leerlos (D-27)', async () => {
    const h = portabilityHarness();
    const result = await h.preview.execute({ text: '{}', sizeBytes: MAX_IMPORT_BYTES + 1 });
    expect(!result.ok && result.error.code).toBe('IMPORT_FILE_TOO_LARGE');
  });

  it('JSON no válido: error estable, sin escribir', async () => {
    const h = portabilityHarness();
    const result = await h.preview.execute(file('{oops'));
    expect(!result.ok && result.error.code).toBe('IMPORT_JSON_INVALID');
  });

  it('el título coincidente solo es un aviso, nunca una clave', async () => {
    const { h } = await seeded();
    const plan = await planFor(h, FIXTURES.exportUnViajeV3);
    const titled = structuredClone(FIXTURES.exportUnViajeV3) as unknown as MutableTrip;
    titled['tripMeta'].title = FIXTURES.exportUnificado.trips[0]!.tripMeta.title;
    const same = await planFor(h, titled);
    expect(plan.candidates[0]!.sameTitleAs).toEqual([]);
    expect(same.candidates[0]!.sameTitleAs).toHaveLength(1);
    expect(same.candidates[0]!.conflict).toBeNull();
    expect(same.warnings.map((w) => w.code)).toContain('POSSIBLE_DUPLICATE_TITLE');
  });

  it('reimportar el mismo archivo detecta el conflicto por legacyId', async () => {
    const { h } = await seeded();
    const plan = await planFor(h, FIXTURES.exportUnificado);
    expect(plan.hasConflicts).toBe(true);
    expect(plan.candidates.every((c) => c.conflict?.by === 'legacyId')).toBe(true);
  });
});

describe('ApplyImport (ADR-014)', () => {
  it('(a) copia: IDs nuevos, sin snapshot y sin tocar lo existente', async () => {
    const { h, firstIds } = await seeded();
    expect(firstIds.every(isUuid)).toBe(true);
    const before = await h.gateway.exportAll();
    const plan = await planFor(h, FIXTURES.exportUnificado);
    const again = await h.apply.execute(plan, { kind: 'copy' });
    expect(again.ok && again.value.backupId).toBeNull();
    const after = await h.gateway.exportAll();
    expect(after).toHaveLength(4);
    for (const trip of before) expect(after).toContainEqual(trip);
    expect(h.backups.backups).toHaveLength(0);
  });

  it('nunca sobrescribe por título (comportamiento de producción no replicado)', async () => {
    const { h } = await seeded();
    const titled = structuredClone(FIXTURES.exportUnViajeV3) as unknown as MutableTrip;
    titled['tripMeta'].title = FIXTURES.exportUnificado.trips[0]!.tripMeta.title;
    const before = await h.gateway.exportAll();
    const result = await h.apply.execute(await planFor(h, titled), { kind: 'copy' });
    expect(result.ok).toBe(true);
    const after = await h.gateway.exportAll();
    expect(after).toHaveLength(3);
    for (const trip of before) expect(after).toContainEqual(trip);
  });

  it('(b) reemplazar coincidentes: snapshot previo, conserva el id V1 y el resto entra como copia', async () => {
    const { h } = await seeded();
    const plan = await planFor(h, FIXTURES.exportUnificado);
    const target = plan.candidates[0]!;
    const result = await h.apply.execute(plan, {
      kind: 'replace-matching',
      sourceIds: [target.sourceId],
    });
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.replaced).toBe(1);
    expect(result.value.backupId).not.toBeNull();
    expect(h.backups.backups.map((b) => b.reason)).toEqual(['pre-import']);
    expect(h.gateway.trips.has(target.conflict!.existingTripId)).toBe(true);
    expect(h.gateway.trips.size).toBe(3);
  });

  it('(b) solo acepta viajes que de verdad coinciden por id', async () => {
    const h = portabilityHarness();
    const plan = await planFor(h, FIXTURES.exportUnificado);
    const result = await h.apply.execute(plan, {
      kind: 'replace-matching',
      sourceIds: [plan.candidates[0]!.sourceId],
    });
    expect(!result.ok && result.error.code).toBe('IMPORT_NOT_A_CONFLICT');
  });

  it('(c) reemplazar todo exige confirmación explícita', async () => {
    const { h } = await seeded();
    const plan = await planFor(h, FIXTURES.exportUnViajeV3);
    const refused = await h.apply.execute(plan, { kind: 'replace-all', confirmed: false });
    expect(!refused.ok && refused.error.code).toBe('IMPORT_REPLACE_NOT_CONFIRMED');
    expect(h.gateway.trips.size).toBe(2);
    expect(h.backups.backups).toHaveLength(0);
  });

  it('(c) reemplazar todo con confirmación: snapshot previo restaurable', async () => {
    const { h } = await seeded();
    const before = await h.gateway.exportAll();
    const plan = await planFor(h, FIXTURES.exportUnViajeV3);
    const result = await h.apply.execute(plan, { kind: 'replace-all', confirmed: true });
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.deleted).toBe(2);
    expect(h.gateway.trips.size).toBe(1);
    const restored = await h.restore.execute(result.value.backupId!, { confirmed: true });
    expect(restored.ok).toBe(true);
    const sort = (l: readonly PortableTrip[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));
    expect(sort(await h.gateway.exportAll())).toEqual(sort(before));
    // La propia restauración dejó otro snapshot: también se puede deshacer.
    expect(h.backups.backups.map((b) => b.reason)).toEqual(['pre-import', 'pre-restore']);
    // Los snapshots de seguridad guardan todo el historial, también el oculto (M3).
    expect(h.gateway.exportedActivity).not.toContain('visible');
  });

  it('m8: tras muchas importaciones con reemplazo, solo quedan los 5 respaldos más recientes', async () => {
    const { h } = await seeded();
    for (let day = 10; day < 17; day++) {
      h.clock.set(`2026-11-${day}T10:00:00.000Z`);
      const plan = await planFor(h, FIXTURES.exportUnViajeV3);
      const applied = await h.apply.execute(plan, { kind: 'replace-all', confirmed: true });
      expect(applied.ok).toBe(true);
    }
    const list = await h.listBackups.execute();
    expect(list).toHaveLength(5);
    expect(list[0]!.createdAt.startsWith('2026-11-16')).toBe(true);
  });

  it('lo que se escribe y se verifica es lo que devuelve conform (ajustes de V1)', async () => {
    const h = portabilityHarness();
    h.gateway.conformWith = (trips) => ({
      trips: trips.map((t) => ({
        ...t,
        tripMeta: { ...t.tripMeta, title: `${t.tripMeta.title}·V1` },
      })),
      warnings: [{ code: 'VALUE_DEFAULTED', detail: 'ajuste simulado' }],
    });
    const result = await h.apply.execute(await planFor(h, FIXTURES.exportUnificado), {
      kind: 'copy',
    });
    if (!result.ok) throw new Error(result.error.code);
    expect([...h.gateway.trips.values()].every((t) => t.tripMeta.title.endsWith('·V1'))).toBe(true);
    expect(result.value.warnings.map((w) => w.detail)).toContain('ajuste simulado');
  });

  it('M3: restaurar un snapshot revoca las migraciones aplicadas desde él, no las anteriores', async () => {
    const { h } = await seeded();
    const record = (id: string, appliedAt: string) => ({
      id,
      sourceKey: 'localStorage#booking-v1',
      checksum: id,
      appliedAt,
      backupId: 'otro',
      counts: {},
      idMap: {},
    });
    h.log.records.push(record('antes', '2026-11-01T10:00:00.000Z'));
    h.clock.set('2026-11-27T10:00:00.000Z');
    const applied = await h.apply.execute(await planFor(h, FIXTURES.exportUnViajeV3), {
      kind: 'replace-all',
      confirmed: true,
    });
    if (!applied.ok) throw new Error(applied.error.code);
    h.log.records.push(record('despues', '2026-11-28T10:00:00.000Z'));
    const restored = await h.restore.execute(applied.value.backupId!, { confirmed: true });
    expect(restored.ok && restored.value.revokedMigrations).toBe(1);
    expect(h.log.records.map((r) => r.id)).toEqual(['antes']);
  });

  it('si el snapshot previo falla, no se reemplaza nada', async () => {
    const { h } = await seeded();
    const before = await h.gateway.exportAll();
    h.backups.failNextSave = true;
    const plan = await planFor(h, FIXTURES.exportUnViajeV3);
    const result = await h.apply.execute(plan, { kind: 'replace-all', confirmed: true });
    expect(!result.ok && result.error.code).toBe('BACKUP_NOT_SAVED');
    expect(await h.gateway.exportAll()).toEqual(before);
  });

  it('D-24 en importación: el vjr_… de este dispositivo se vincula al perfil V1', async () => {
    const profile = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Perfil V1',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    const h = portabilityHarness({ [LEGACY_KEYS.profileV1]: raw(FIXTURES.profileV1) }, profile);
    await h.apply.execute(await planFor(h, FIXTURES.exportUnificado), { kind: 'copy' });
    const linked = (await h.gateway.exportAll())
      .flatMap((t) => t.tripMeta.travelers.map((m) => m.viajeroId))
      .filter((v) => v !== '');
    expect(new Set(linked)).toEqual(new Set([profile.id]));
  });
});

describe('ExportBackup y RestoreBackup (TV1-024, D-07, D-27)', () => {
  it('por defecto excluye datos personales, localizadores y adjuntos, y lo cuenta', async () => {
    const { h } = await seeded();
    const result = await h.exportBackup.execute();
    if (!result.ok) throw new Error(result.error.code);
    // «Exportar respaldo» lleva la bitácora que ve el Resumen (M3).
    expect(h.gateway.exportedActivity.at(-1)).toBe('visible');
    expect(result.value.fileName).toBe('traveler-respaldo-2026-11-26.json');
    expect(result.value.excluded.personalDataFields).toBeGreaterThan(0);
    expect(result.value.excluded.attachments).toBeGreaterThan(0);
    const content = JSON.parse(h.exporter.files[0]!.content);
    expect(content).toMatchObject({ format: 'serbaros-traveler-backup', version: 6 });
    for (const trip of content.trips as PortableTrip[]) {
      for (const member of trip.tripMeta.travelers) {
        for (const f of PERSONAL_DATA_FIELDS) expect(member[f]).toBe('');
      }
      expect(trip.tripMeta.coverImage).toBe('');
      expect(trip.booking.items.every((i) => i.code === '')).toBe(true);
      expect(trip.booking.payments.every((p) => p.receiptDataUrl === '')).toBe(true);
    }
    expect(h.exporter.files[0]!.content).not.toContain('@example.com');
  });

  it('con las casillas marcadas incluye PII y adjuntos', async () => {
    const { h } = await seeded();
    const result = await h.exportBackup.execute({
      includePersonalData: true,
      includeAttachments: true,
    });
    expect(result.ok && result.value.excluded).toEqual({
      personalDataFields: 0,
      bookingCodes: 0,
      attachments: 0,
    });
    expect(h.exporter.files[0]!.content).toContain('@example.com');
    expect(h.exporter.files[0]!.content).toContain('data:image/png;base64,');
  });

  it('round-trip v6: exportar todo e importarlo en otro dispositivo da los mismos viajes', async () => {
    const { h } = await seeded();
    await h.exportBackup.execute({ includePersonalData: true, includeAttachments: true });
    const other = portabilityHarness();
    const plan = await planFor(other, h.exporter.files[0]!.content);
    expect(plan.format).toBe('native-v6');
    expect(plan.warnings.map((w) => w.code)).not.toContain('UNKNOWN_FIELDS_DROPPED');
    await other.apply.execute(plan, { kind: 'copy' });
    const strip = (t: PortableTrip) => {
      const rest = omitKey(omitKey(t, 'id'), 'legacy');
      return JSON.parse(JSON.stringify(rest).replace(/[0-9a-f-]{36}/g, 'ID'));
    };
    const a = (await h.gateway.exportAll()).map(strip);
    const b = (await other.gateway.exportAll()).map(strip);
    expect(b).toEqual(a);
    // La traza al legacy sobrevive al respaldo: reimportar el original se detecta como conflicto.
    const again = await planFor(other, FIXTURES.exportUnificado);
    expect(again.hasConflicts).toBe(true);
  });

  it('un respaldo sin PII avisa al importarlo de que no restaura el viaje completo (ADR-007)', async () => {
    const { h } = await seeded();
    await h.exportBackup.execute();
    const plan = await planFor(portabilityHarness(), h.exporter.files[0]!.content);
    expect(plan.warnings.map((w) => w.code)).toContain('PERSONAL_DATA_ABSENT');
  });

  it('RestoreBackup exige confirmación y comprueba la integridad', async () => {
    const { h } = await seeded();
    const plan = await planFor(h, FIXTURES.exportUnViajeV3);
    const applied = await h.apply.execute(plan, { kind: 'replace-all', confirmed: true });
    const id = applied.ok ? applied.value.backupId! : '';
    const unconfirmed = await h.restore.execute(id, { confirmed: false });
    expect(!unconfirmed.ok && unconfirmed.error.code).toBe('RESTORE_NOT_CONFIRMED');
    const stored = h.backups.backups[0]! as { payload: string };
    stored.payload = stored.payload.replace('Viaje', 'Viajx');
    const corrupt = await h.restore.execute(id, { confirmed: true });
    expect(!corrupt.ok && corrupt.error.code).toBe('BACKUP_CORRUPT');
    const missing = await h.restore.execute('no-existe', { confirmed: true });
    expect(!missing.ok && missing.error.code).toBe('BACKUP_NOT_FOUND');
  });

  it('m1: RestoreBackup usa replaceAll y borra viajes creados en otra pestaña antes del commit', async () => {
    const { h, firstIds } = await seeded();
    const applied = await h.apply.execute(await planFor(h, FIXTURES.exportUnViajeV3), {
      kind: 'replace-all',
      confirmed: true,
    });
    const id = applied.ok ? applied.value.backupId! : '';
    const sample = Array.from(h.gateway.trips.values())[0]!;
    const originalApply = h.gateway.apply.bind(h.gateway);
    h.gateway.apply = async (changes) => {
      h.gateway.trips.set('extra-tab-trip', {
        ...sample,
        id: 'extra-tab-trip',
        tripMeta: { ...sample.tripMeta, title: 'Otra pestaña' },
      });
      await originalApply(changes);
    };

    const restored = await h.restore.execute(id, { confirmed: true });
    expect(restored.ok).toBe(true);
    expect(Array.from(h.gateway.trips.keys()).sort()).toEqual([...firstIds].sort());
  });

  it('ListLocalBackupsQuery no devuelve el contenido de los snapshots', async () => {
    const { h } = await seeded();
    await h.apply.execute(await planFor(h, FIXTURES.exportUnViajeV3), {
      kind: 'replace-all',
      confirmed: true,
    });
    const list = await h.listBackups.execute();
    expect(list).toHaveLength(1);
    expect(list[0]).not.toHaveProperty('payload');
    expect(list[0]).toMatchObject({ reason: 'pre-import', label: '2 viajes' });
  });

  it('exporta 1 viaje seleccionado sin perfil, con nombre específico y round-trip limpio', async () => {
    const profile = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Perfil Local',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    const h = portabilityHarness({}, profile);
    const applied = await h.apply.execute(await planFor(h, FIXTURES.exportUnificado), {
      kind: 'copy',
    });
    if (!applied.ok) throw new Error(applied.error.code);
    const firstId = applied.value.written[0]!;

    const exported = await h.exportBackup.execute({
      includePersonalData: false,
      includeAttachments: false,
      tripIds: [firstId],
    });
    if (!exported.ok) throw new Error(exported.error.code);
    const [firstTrip] = await h.gateway.exportAll({ tripIds: [firstId] });
    expect(exported.value.trips).toBe(1);
    expect(exported.value.fileName).toMatch(/^traveler-viaje-[a-z0-9-]+-2026-11-26\.json$/);
    const payload = JSON.parse(h.exporter.files.at(-1)!.content);
    expect(payload.profile).toBeNull();
    expect(payload.options).toEqual({ includePersonalData: false, includeAttachments: false });
    expect(payload.trips.map((t: PortableTrip) => t.id)).toEqual([firstId]);
    expect(payload.trips[0].tripMeta.title).toBe(firstTrip!.tripMeta.title);

    const other = portabilityHarness();
    const importPlan = await planFor(other, h.exporter.files.at(-1)!.content);
    expect(importPlan.candidates).toHaveLength(1);
    const imported = await other.apply.execute(importPlan, { kind: 'copy' });
    expect(imported.ok).toBe(true);
    expect(await other.gateway.exportAll()).toHaveLength(1);
  });

  it('exporta varios viajes seleccionados sin perfil y rechaza selección vacía o inexistente', async () => {
    const profile = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Perfil Local',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    const h = portabilityHarness({}, profile);
    const firstBatch = await h.apply.execute(await planFor(h, FIXTURES.exportUnificado), {
      kind: 'copy',
    });
    const extra = await h.apply.execute(await planFor(h, FIXTURES.exportUnViajeV3), {
      kind: 'copy',
    });
    if (!firstBatch.ok || !extra.ok) throw new Error('seed failed');
    const selectedIds = [firstBatch.value.written[0]!, extra.value.written[0]!];

    const multi = await h.exportBackup.execute({
      includePersonalData: false,
      includeAttachments: false,
      tripIds: selectedIds,
    });
    if (!multi.ok) throw new Error(multi.error.code);
    expect(multi.value.trips).toBe(2);
    expect(multi.value.fileName).toBe('traveler-respaldo-2026-11-26.json');
    const payload = JSON.parse(h.exporter.files.at(-1)!.content);
    expect(payload.profile).toBeNull();
    expect(payload.trips.map((t: PortableTrip) => t.id)).toEqual(selectedIds);

    const empty = await h.exportBackup.execute({
      includePersonalData: false,
      includeAttachments: false,
      tripIds: [],
    });
    expect(!empty.ok && empty.error.code).toBe('EXPORT_NO_TRIPS_SELECTED');

    const missing = await h.exportBackup.execute({
      includePersonalData: false,
      includeAttachments: false,
      tripIds: ['00000000-0000-4000-8000-000000000999'],
    });
    expect(!missing.ok && missing.error.code).toBe('EXPORT_NO_TRIPS_SELECTED');

    const full = await h.exportBackup.execute({
      includePersonalData: false,
      includeAttachments: false,
    });
    if (!full.ok) throw new Error(full.error.code);
    expect(full.value.trips).toBe(3);
    expect(JSON.parse(h.exporter.files.at(-1)!.content).profile).toEqual(profile);
  });
});
