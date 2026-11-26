import { LEGACY_KEYS } from '../../application/legacy-storage-reader';
import { LEGACY_DUMP_FORMAT, LEGACY_DUMP_RECIPIENT } from '../../domain/legacy-dump';
import { omitKey, type PortableTrip } from '../../domain/portable-trip';
import { FIXTURES, raw } from '../../testing/legacy-fixtures';
import { portabilityHarness as harness } from '../../testing/portability-harness';
import { JsonLegacyFormatReader } from './json-legacy-format-reader';

const portabilityHarness = (
  ...args: Parameters<typeof harness> extends [unknown, ...infer R] ? R : never
) => harness(new JsonLegacyFormatReader(), ...args);

const LEGACY = {
  [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4),
  [LEGACY_KEYS.profileV1]: raw(FIXTURES.profileV1),
  [LEGACY_KEYS.themeV1]: FIXTURES.themeV1,
};

describe('D-30: datos de la versión anterior (migración manual)', () => {
  it('con claves legacy se muestra el aviso; solo con el tema, no', async () => {
    expect(await portabilityHarness(LEGACY).legacyStatus.execute()).toEqual({
      hasLegacyData: true,
      hasErasableData: true,
      showNotice: true,
      hasExportedDump: false,
    });
    expect(
      await portabilityHarness({ [LEGACY_KEYS.themeV1]: 'daylight' }).legacyStatus.execute(),
    ).toEqual({
      hasLegacyData: false,
      hasErasableData: false,
      showNotice: false,
      hasExportedDump: false,
    });
  });

  it('«Exportar mis datos» exige aceptar el aviso de PII y descarga las claves sin transformar', async () => {
    const h = portabilityHarness(LEGACY);
    const refused = await h.exportLegacy.execute({ personalDataAcknowledged: false });
    expect(!refused.ok && refused.error.code).toBe('LEGACY_EXPORT_NOT_CONFIRMED');
    expect(h.exporter.files).toHaveLength(0);

    const result = await h.exportLegacy.execute({ personalDataAcknowledged: true });
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.fileName).toBe('traveler-datos-version-anterior-2026-11-26.json');
    const dump = JSON.parse(h.exporter.files[0]!.content);
    expect(dump).toMatchObject({ format: LEGACY_DUMP_FORMAT, version: 1 });
    // Copia completa y literal, PII incluida (D-30): cada clave es el valor crudo de localStorage.
    expect(dump.keys).toEqual(LEGACY);
    expect(h.exporter.files[0]!.content).toContain('@example.com');
    expect(LEGACY_DUMP_RECIPIENT).toBe('sergio.barrientos@serbaros.com');
  });

  it('«Empezar de cero» exige confirmar, cierra el aviso y no toca las claves legacy', async () => {
    const h = portabilityHarness(LEGACY);
    const before = structuredClone(h.storage.values);
    const refused = await h.dismissNotice.execute({ confirmed: false });
    expect(!refused.ok && refused.error.code).toBe('START_FRESH_NOT_CONFIRMED');
    expect((await h.dismissNotice.execute({ confirmed: true })).ok).toBe(true);
    expect(await h.legacyStatus.execute()).toEqual({
      hasLegacyData: true,
      hasErasableData: true,
      showNotice: false,
      hasExportedDump: false,
    });
    expect(h.storage.values).toEqual(before);
    // Se pueden seguir exportando desde /respaldo.
    expect((await h.exportLegacy.execute({ personalDataAcknowledged: true })).ok).toBe(true);
  });

  it('D-37: rechaza borrar sin exportar o sin confirmar; tras exportar borra solo v4/v3/v2 y cierra el aviso', async () => {
    const h = portabilityHarness({
      ...LEGACY,
      [LEGACY_KEYS.savedMapV3]: raw(FIXTURES.savedMapV3),
      [LEGACY_KEYS.savedMapV2]: '{"pinnedCities":[]}',
    });
    const unconfirmed = await h.eraseLegacy.execute({ confirmed: false });
    expect(!unconfirmed.ok && unconfirmed.error.code).toBe('LEGACY_ERASE_NOT_CONFIRMED');
    const withoutExport = await h.eraseLegacy.execute({ confirmed: true });
    expect(!withoutExport.ok && withoutExport.error.code).toBe('LEGACY_ERASE_WITHOUT_EXPORT');
    expect(h.legacyEraser.calls).toBe(0);

    expect((await h.exportLegacy.execute({ personalDataAcknowledged: true })).ok).toBe(true);
    const erased = await h.eraseLegacy.execute({ confirmed: true });
    expect(erased.ok).toBe(true);
    expect(h.legacyEraser.calls).toBe(1);
    expect(h.storage.values[LEGACY_KEYS.multitripV4]).toBeUndefined();
    expect(h.storage.values[LEGACY_KEYS.savedMapV3]).toBeUndefined();
    expect(h.storage.values[LEGACY_KEYS.savedMapV2]).toBeUndefined();
    expect(h.storage.values[LEGACY_KEYS.profileV1]).toBe(LEGACY[LEGACY_KEYS.profileV1]);
    expect(h.storage.values[LEGACY_KEYS.themeV1]).toBe(LEGACY[LEGACY_KEYS.themeV1]);
    expect(await h.legacyStatus.execute()).toEqual({
      hasLegacyData: true,
      hasErasableData: false,
      showNotice: false,
      hasExportedDump: true,
    });
  });

  it('importar el volcado en /respaldo: vista previa, copia y round-trip sin pérdida', async () => {
    const source = portabilityHarness(LEGACY);
    await source.exportLegacy.execute({ personalDataAcknowledged: true });
    const dumpText = source.exporter.files[0]!.content;

    const target = portabilityHarness();
    const plan = await target.preview.execute({ text: dumpText, sizeBytes: dumpText.length });
    if (!plan.ok) throw new Error(plan.error.code);
    expect(plan.value.format).toBe('legacy-dump');
    expect(plan.value.candidates).toHaveLength(2);
    const applied = await target.apply.execute(plan.value, { kind: 'copy' });
    if (!applied.ok) throw new Error(applied.error.code);
    expect(target.gateway.trips.size).toBe(2);

    // Round-trip: respaldo v5 completo → otro dispositivo → mismos viajes.
    await target.exportBackup.execute({ includePersonalData: true, includeAttachments: true });
    const v5 = target.exporter.files.at(-1)!.content;
    const third = portabilityHarness();
    const again = await third.preview.execute({ text: v5, sizeBytes: v5.length });
    if (!again.ok) throw new Error(again.error.code);
    await third.apply.execute(again.value, { kind: 'copy' });
    const shape = (t: PortableTrip) => {
      const copy = omitKey(omitKey(t, 'id'), 'legacy');
      return JSON.parse(JSON.stringify(copy).replace(/[0-9a-f-]{36}/g, 'ID'));
    };
    expect((await third.gateway.exportAll()).map(shape)).toEqual(
      (await target.gateway.exportAll()).map(shape),
    );
  });

  it('un volcado con v4 truncado se importa desde v3 con aviso (la vista previa lo muestra)', async () => {
    const h = portabilityHarness({
      [LEGACY_KEYS.multitripV4]: raw(FIXTURES.multitripV4).slice(0, 400),
      [LEGACY_KEYS.savedMapV3]: raw(FIXTURES.savedMapV3),
    });
    await h.exportLegacy.execute({ personalDataAcknowledged: true });
    const text = h.exporter.files[0]!.content;
    const plan = await portabilityHarness().preview.execute({ text, sizeBytes: text.length });
    if (!plan.ok) throw new Error(plan.error.code);
    expect(plan.value.candidates).toHaveLength(1);
    expect(plan.value.warnings.map((w) => w.code)).toContain('LEGACY_V4_UNREADABLE');
  });

  it('m2: un volcado con v4 corrupto y sin v3/v2 devuelve IMPORT_LEGACY_V4_UNREADABLE', async () => {
    const dump = JSON.stringify({
      format: LEGACY_DUMP_FORMAT,
      version: 1,
      exportedAt: '2026-11-25T10:00:00.000Z',
      keys: { [LEGACY_KEYS.multitripV4]: '{corrupto' },
    });
    const plan = await portabilityHarness().preview.execute({ text: dump, sizeBytes: dump.length });
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.error.code).toBe('IMPORT_LEGACY_V4_UNREADABLE');
  });

  it('importar no sobrescribe por título: un volcado con el mismo título entra como copia', async () => {
    const h = portabilityHarness(LEGACY);
    await h.exportLegacy.execute({ personalDataAcknowledged: true });
    const text = h.exporter.files[0]!.content;
    for (let i = 0; i < 2; i++) {
      const plan = await h.preview.execute({ text, sizeBytes: text.length });
      if (!plan.ok) throw new Error(plan.error.code);
      await h.apply.execute(plan.value, { kind: 'copy' });
    }
    expect(h.gateway.trips.size).toBe(4);
  });

  it('EraseAllData (D-26): exige confirmar, borra lo local y no toca las claves legacy', async () => {
    const h = portabilityHarness(LEGACY);
    const before = structuredClone(h.storage.values);
    const refused = await h.eraseAll.execute({ confirmed: false });
    expect(!refused.ok && refused.error.code).toBe('ERASE_NOT_CONFIRMED');
    expect(h.eraser.calls).toBe(0);
    expect((await h.eraseAll.execute({ confirmed: true })).ok).toBe(true);
    expect(h.eraser.calls).toBe(1);
    expect(h.storage.values).toEqual(before);
  });
});
