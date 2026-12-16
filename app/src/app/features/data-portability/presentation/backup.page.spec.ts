import { ok } from '@/shared/kernel/domain/result';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ApplyImport } from '../application/apply-import.use-case';
import { ExportBackup } from '../application/export-backup.use-case';
import {
  EraseAllData,
  EraseLegacyStorage,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
} from '../application/legacy-data.use-cases';
import { LEGACY_KEYS, type LegacyKey } from '../application/legacy-storage-reader';
import {
  ListExportableTripsQuery,
  ListLocalBackupsQuery,
} from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup } from '../application/restore-backup.use-case';
import { MAX_IMPORT_BYTES } from '../domain/import-limits';
import type { PortableTrip } from '../domain/portable-trip';
import { portabilityHarness } from '../testing/portability-harness';
import { FIXTURES } from '../testing/legacy-fixtures';
import { StubLegacyFormatReader } from '../testing/stub-legacy-format-reader';
import { BackupPage } from './backup.page';
import { QUOTA_WITHOUT_ATTACHMENTS, WARNING_TEXT } from './portability-messages';
import { PortabilityStore } from './portability.store';

function setup(
  legacy: Partial<Record<LegacyKey, string>> = {},
  reader = new StubLegacyFormatReader(),
  options: {
    readonly queryViaje?: string;
    readonly seed?: (h: ReturnType<typeof portabilityHarness>) => void;
  } = {},
) {
  const h = portabilityHarness(reader, legacy);
  options.seed?.(h);
  TestBed.configureTestingModule({
    imports: [BackupPage],
    providers: [
      { provide: PreviewImport, useValue: h.preview },
      { provide: ApplyImport, useValue: h.apply },
      { provide: ExportBackup, useValue: h.exportBackup },
      { provide: RestoreBackup, useValue: h.restore },
      { provide: ListLocalBackupsQuery, useValue: h.listBackups },
      { provide: ListExportableTripsQuery, useValue: h.listTrips },
      { provide: GetLegacyDataStatusQuery, useValue: h.legacyStatus },
      { provide: ExportLegacyData, useValue: h.exportLegacy },
      { provide: EraseLegacyStorage, useValue: h.eraseLegacy },
      { provide: EraseAllData, useValue: h.eraseAll },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap(
              options.queryViaje ? { viaje: options.queryViaje } : {},
            ),
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(BackupPage);
  const store = fixture.debugElement.injector.get(PortabilityStore);
  return { h, fixture, store, el: fixture.nativeElement as HTMLElement };
}

/** Los casos de uso encadenan varias promesas (sin zone.js): se deja correr la cola de tareas. */
async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
  await fixture.whenStable();
}

const button = (el: HTMLElement, text: string) =>
  Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(text))!;

describe('BackupPage (TV1-024, D-26, D-30)', () => {
  it('las casillas de PII y adjuntos empiezan desmarcadas (D-07, D-27)', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
    expect(boxes).toHaveLength(2);
    expect(boxes.every((b) => !b.checked)).toBe(true);
  });

  it('D-46: al marcar «incluir adjuntos» avisa del tamaño del archivo', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    expect(el.querySelector('[data-testid=attachments-size-note]')).toBeNull();
    const boxes = el.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    boxes[1]!.click();
    await settle(fixture);
    expect(el.querySelector('[data-testid=attachments-size-note]')?.textContent).toContain(
      'puede ocupar muchos megas',
    );
  });

  it('D-46: si el archivo exportado supera los 50 MB, avisa de que no se podrá importar', async () => {
    const { fixture, el, store } = setup();
    await settle(fixture);
    store.lastExport.set({
      fileName: 'traveler-respaldo.json',
      checksum: 'x',
      trips: 1,
      sizeBytes: MAX_IMPORT_BYTES + 1,
      exceedsImportLimit: true,
      options: { includePersonalData: false, includeAttachments: true },
      excluded: { personalDataFields: 0, bookingCodes: 0, attachments: 0 },
    });
    await settle(fixture);
    expect(el.querySelector('[data-testid=export-too-large]')?.textContent).toContain('50 MB');
  });

  it('exporta sin PII por defecto y lo confirma con un mensaje', async () => {
    const { fixture, el, h } = setup();
    await settle(fixture);
    button(el, 'Descargar respaldo JSON').click();
    await settle(fixture);
    expect(JSON.parse(h.exporter.files[0]!.content).options).toEqual({
      includePersonalData: false,
      includeAttachments: false,
    });
    expect(el.textContent).toContain('Respaldo descargado');
  });

  it('un archivo de más de 50 MB se rechaza sin leerlo', async () => {
    const { fixture, el, store } = setup();
    await settle(fixture);
    const text = vi.fn(async () => '{}');
    await store.preview({ sizeBytes: MAX_IMPORT_BYTES + 1, text });
    await settle(fixture);
    expect(text).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('50 MB');
  });

  it('sin datos legacy no hay tarjeta; con ellos se pueden exportar tras el aviso de PII', async () => {
    const empty = setup();
    await settle(empty.fixture);
    expect(empty.el.querySelector('[data-testid=legacy-data-card]')).toBeNull();
    TestBed.resetTestingModule();

    const { fixture, el, h } = setup({ [LEGACY_KEYS.multitripV4]: '{"trips":[]}' });
    await settle(fixture);
    expect(el.querySelector('[data-testid=legacy-data-card]')).not.toBeNull();
    expect(button(el, 'Borrar datos de la versión anterior')).toBeUndefined();
    button(el, 'Exportar datos de la versión anterior').click();
    await settle(fixture);
    expect(document.body.textContent).toContain('Este archivo contiene datos personales');
    expect(h.exporter.files).toHaveLength(0);

    Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid=confirm-dialog-ok]'))
      .find((b) => b.closest('[role=alertdialog]')?.textContent?.includes('datos personales'))!
      .click();
    await settle(fixture);
    expect(button(el, 'Borrar datos de la versión anterior')).toBeDefined();
  });

  it('tras importar muestra, sin repetir, los avisos de lo que se ajustó al escribir (M1)', async () => {
    const trip = structuredClone(FIXTURES.multitripV4.trips[0]) as unknown as PortableTrip;
    const reader = new StubLegacyFormatReader(
      ok({ format: 'native-v5', trips: [trip], activeTripId: null, profile: null, warnings: [] }),
    );
    const { fixture, el, h, store } = setup({}, reader);
    h.gateway.conformWith = (trips) => ({
      trips: structuredClone(trips) as PortableTrip[],
      warnings: [
        { code: 'AMOUNT_ROUNDED', tripId: trips[0]!.id },
        { code: 'AMOUNT_ROUNDED', tripId: trips[0]!.id },
        { code: 'STOP_NOT_FOUND', tripId: trips[0]!.id },
      ],
    });
    await settle(fixture);
    await store.preview({ sizeBytes: 10, text: async () => '{}' });
    await settle(fixture);
    expect(el.querySelector('[data-testid=import-warnings]')).toBeNull();
    button(el, 'Importar').click();
    await settle(fixture);

    expect(el.textContent).toContain('Importación completada');
    const items = Array.from(el.querySelectorAll('[data-testid=import-warnings] li')).map((li) =>
      li.textContent?.trim(),
    );
    expect(items).toEqual([WARNING_TEXT.AMOUNT_ROUNDED, WARNING_TEXT.STOP_NOT_FOUND]);
  });

  it('m8: si falta cuota para los adjuntos, ofrece «Importar sin adjuntos» y lo importa sin ellos', async () => {
    const base = structuredClone(FIXTURES.multitripV4.trips[0]) as unknown as PortableTrip;
    const trip: PortableTrip = {
      ...base,
      tripMeta: { ...base.tripMeta, coverImage: 'data:image/jpeg;base64,/9j/4AAQ' },
    };
    const reader = new StubLegacyFormatReader(
      ok({ format: 'native-v6', trips: [trip], activeTripId: null, profile: null, warnings: [] }),
    );
    const { fixture, el, h, store } = setup({}, reader);
    await settle(fixture);
    await store.preview({ sizeBytes: 10, text: async () => '{}' });
    await settle(fixture);
    expect(el.querySelector('[data-testid=import-without-attachments]')).toBeNull();

    h.gateway.nextApplyError = Object.assign(new Error('q'), { name: 'QuotaExceededError' });
    button(el, 'Importar').click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No queda espacio');
    expect(h.gateway.trips.size).toBe(0);
    const retry = el.querySelector<HTMLButtonElement>('[data-testid=import-without-attachments]');
    expect(retry?.textContent).toContain('Importar sin adjuntos');

    retry!.click();
    await settle(fixture);
    expect(el.textContent).toContain('Importación completada');
    expect(el.textContent?.replace(/\s+/g, ' ')).toMatch(/Se importó sin \d+ adjuntos? \(portadas/);
    expect(el.querySelector('[data-testid=import-without-attachments]')).toBeNull();
    const [saved] = h.gateway.trips.values();
    expect(saved!.tripMeta.coverImage).toBe('');
  });

  it('m8: sin adjuntos que quitar, la falta de cuota no ofrece «Importar sin adjuntos»', async () => {
    const base = structuredClone(FIXTURES.multitripV4.trips[0]) as unknown as PortableTrip;
    const { stripTrip } = await import('../domain/backup-format');
    const trip = stripTrip(base, { includePersonalData: true, includeAttachments: false }).trip;
    const reader = new StubLegacyFormatReader(
      ok({ format: 'native-v6', trips: [trip], activeTripId: null, profile: null, warnings: [] }),
    );
    const { fixture, el, h, store } = setup({}, reader);
    await settle(fixture);
    await store.preview({ sizeBytes: 10, text: async () => '{}' });
    await settle(fixture);
    h.gateway.nextApplyError = Object.assign(new Error('q'), { name: 'QuotaExceededError' });
    button(el, 'Importar').click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')?.textContent).toContain(QUOTA_WITHOUT_ATTACHMENTS);
    expect(el.querySelector('[data-testid=import-without-attachments]')).toBeNull();
  });

  it('avisa de la retención de respaldos (m8)', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    expect(el.textContent).toContain('Se guardan los 5 más recientes de cada tipo');
  });

  it('«Borrar todos los datos» pide confirmación antes de borrar (D-21)', async () => {
    const { fixture, el, h } = setup();
    await settle(fixture);
    button(el, 'Borrar todos los datos').click();
    await settle(fixture);
    expect(document.body.textContent).toContain('¿Borrar todos los datos?');
    expect(h.eraser.calls).toBe(0);
  });

  const seedTwoTrips = (h: ReturnType<typeof portabilityHarness>) => {
    const base = structuredClone(FIXTURES.multitripV4.trips[0]) as unknown as PortableTrip;
    h.profiles.profile = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Viajero',
      createdAt: '2026-11-20T10:00:00.000Z',
      seenNotifications: [],
    };
    h.gateway.trips.set('trip-1', {
      ...base,
      id: 'trip-1',
      tripMeta: { ...base.tripMeta, title: 'Japón en primavera' },
    });
    h.gateway.trips.set('trip-2', {
      ...structuredClone(base),
      id: 'trip-2',
      tripMeta: { ...base.tripMeta, title: 'Ruta Islandia' },
    });
  };

  it('permite elegir 1 o varios viajes para exportar con «Elegir viajes» y botones Todos/Ninguno', async () => {
    const { fixture, el, h } = setup({}, new StubLegacyFormatReader(), { seed: seedTwoTrips });
    await settle(fixture);

    expect(el.querySelector('[data-testid=export-trip-picker]')).toBeNull();
    el.querySelector<HTMLInputElement>('input[name="export-scope"][value="selected"]')!.click();
    await settle(fixture);

    const picker = el.querySelector('[data-testid=export-trip-picker]')!;
    expect(picker).not.toBeNull();
    expect(button(el, 'Descargar respaldo JSON').disabled).toBe(true);

    const tripChecks = Array.from(
      picker.querySelectorAll<HTMLInputElement>('input[type=checkbox]'),
    );
    expect(tripChecks).toHaveLength(2);
    tripChecks[0]!.click();
    await settle(fixture);

    const singleBtn = button(el, 'Descargar 1 viaje JSON');
    expect(singleBtn.disabled).toBe(false);
    singleBtn.click();
    await settle(fixture);

    expect(h.exporter.files).toHaveLength(1);
    expect(h.exporter.files[0]!.fileName).toBe('traveler-viaje-japon-en-primavera-2026-11-26.json');
    const singleJson = JSON.parse(h.exporter.files[0]!.content);
    expect(singleJson.profile).toBeNull();
    expect(singleJson.trips.map((t: PortableTrip) => t.id)).toEqual(['trip-1']);

    button(picker as HTMLElement, 'Todos').click();
    await settle(fixture);
    const multiBtn = button(el, 'Descargar 2 viajes JSON');
    expect(multiBtn.disabled).toBe(false);
    multiBtn.click();
    await settle(fixture);

    expect(h.exporter.files).toHaveLength(2);
    expect(h.exporter.files[1]!.fileName).toBe('traveler-respaldo-2026-11-26.json');
    expect(JSON.parse(h.exporter.files[1]!.content).trips).toHaveLength(2);

    button(picker as HTMLElement, 'Ninguno').click();
    await settle(fixture);
    expect(button(el, 'Descargar respaldo JSON').disabled).toBe(true);
  });

  it('preselecciona «Elegir viajes» y el viaje indicado cuando llega con ?viaje=<id>', async () => {
    const { fixture, el, h } = setup({}, new StubLegacyFormatReader(), {
      queryViaje: 'trip-2',
      seed: seedTwoTrips,
    });
    await settle(fixture);

    const picker = el.querySelector('[data-testid=export-trip-picker]')!;
    expect(picker).not.toBeNull();
    const checks = Array.from(picker.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
    expect(checks.map((c) => c.checked)).toEqual([false, true]);
    button(el, 'Descargar 1 viaje JSON').click();
    await settle(fixture);

    expect(h.exporter.files[0]!.fileName).toBe('traveler-viaje-ruta-islandia-2026-11-26.json');
    expect(JSON.parse(h.exporter.files[0]!.content).trips.map((t: PortableTrip) => t.id)).toEqual([
      'trip-2',
    ]);
  });
});
