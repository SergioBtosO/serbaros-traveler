import { TestBed } from '@angular/core/testing';
import { ApplyImport } from '../application/apply-import.use-case';
import { ExportBackup } from '../application/export-backup.use-case';
import { MigrateLegacyStorage } from '../application/migrate-legacy-storage.use-case';
import { ListLocalBackupsQuery } from '../application/portability.queries';
import { PreviewImport } from '../application/preview-import.use-case';
import { RestoreBackup } from '../application/restore-backup.use-case';
import { MAX_IMPORT_BYTES } from '../domain/import-limits';
import type { ParsedSource } from '../domain/import-plan';
import type { PortableTrip } from '../domain/portable-trip';
import { portabilityHarness } from '../testing/portability-harness';
import { StubLegacyFormatReader } from '../testing/stub-legacy-format-reader';
import { BackupPage } from './backup.page';
import { PortabilityStore } from './portability.store';

function setup(storage: ParsedSource | null = null) {
  const h = portabilityHarness(new StubLegacyFormatReader(undefined, storage));
  TestBed.configureTestingModule({
    imports: [BackupPage],
    providers: [
      { provide: PreviewImport, useValue: h.preview },
      { provide: ApplyImport, useValue: h.apply },
      { provide: ExportBackup, useValue: h.exportBackup },
      { provide: RestoreBackup, useValue: h.restore },
      { provide: MigrateLegacyStorage, useValue: h.migrate },
      { provide: ListLocalBackupsQuery, useValue: h.listBackups },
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

describe('BackupPage (TV1-024)', () => {
  it('las casillas de PII y adjuntos empiezan desmarcadas (D-07, D-27)', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
    expect(boxes).toHaveLength(2);
    expect(boxes.every((b) => !b.checked)).toBe(true);
  });

  it('exporta sin PII por defecto y lo confirma con un mensaje', async () => {
    const { fixture, el, h } = setup();
    await settle(fixture);
    const button = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Descargar respaldo'),
    )!;
    button.click();
    await settle(fixture);
    expect(h.exporter.files).toHaveLength(1);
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

  it('muestra la tarjeta de migración cuando hay datos de la versión anterior', async () => {
    const trip = { id: 'trip_1', tripMeta: { title: 'Viaje antiguo' } } as unknown as PortableTrip;
    const { fixture, el } = setup({
      format: 'multitrip-v4',
      trips: [
        {
          ...trip,
          routes: [],
          booking: emptyBooking(),
          agenda: { entries: [], meta: {} },
          history: [],
          tripMeta: { ...trip.tripMeta, travelers: [], origins: [], coverImage: '' },
        } as unknown as PortableTrip,
      ],
      activeTripId: 'trip_1',
      profile: null,
      warnings: [],
    });
    await settle(fixture);
    expect(el.querySelector('[data-testid=migration-card]')?.textContent).toContain(
      'Viaje antiguo',
    );
  });
});

function emptyBooking() {
  return {
    items: [],
    payments: [],
    fund: { closed: false, contributions: [] },
    subgroups: [],
    checklist: [],
  };
}
