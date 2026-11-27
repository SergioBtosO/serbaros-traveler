import { TestBed } from '@angular/core/testing';
import {
  DismissLegacyNotice,
  EraseLegacyStorage,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
} from '../application/legacy-data.use-cases';
import { LEGACY_KEYS, type LegacyKey } from '../application/legacy-storage-reader';
import { portabilityHarness } from '../testing/portability-harness';
import { StubLegacyFormatReader } from '../testing/stub-legacy-format-reader';
import { LegacyDataNoticeComponent } from './legacy-data-notice.component';

function setup(legacy: Partial<Record<LegacyKey, string>>) {
  const h = portabilityHarness(new StubLegacyFormatReader(), legacy);
  TestBed.configureTestingModule({ imports: [LegacyDataNoticeComponent] });
  // Los proveedores reales van en el componente: se sustituyen por los casos de uso con dobles.
  TestBed.overrideComponent(LegacyDataNoticeComponent, {
    set: {
      providers: [
        { provide: GetLegacyDataStatusQuery, useValue: h.legacyStatus },
        { provide: ExportLegacyData, useValue: h.exportLegacy },
        { provide: DismissLegacyNotice, useValue: h.dismissNotice },
        { provide: EraseLegacyStorage, useValue: h.eraseLegacy },
      ],
    },
  });
  const fixture = TestBed.createComponent(LegacyDataNoticeComponent);
  return { h, fixture, el: fixture.nativeElement as HTMLElement };
}

/**
 * Aceptar del diálogo con ese título. Puede haber otro diálogo de confirmación todavía en el DOM
 * mientras se cierra, así que no vale el primer `confirm-dialog-ok` del documento.
 */
function confirmButton(title: string): HTMLButtonElement {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-testid=confirm-dialog-ok]'),
  ).find((b) => b.closest('[role=alertdialog]')?.textContent?.includes(title));
  if (!button) throw new Error(`Sin diálogo «${title}»`);
  return button;
}

async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
}

describe('LegacyDataNoticeComponent (D-30)', () => {
  it('sin datos legacy no muestra nada', async () => {
    const { fixture, el } = setup({ [LEGACY_KEYS.themeV1]: 'daylight' });
    await settle(fixture);
    expect(el.querySelector('[data-testid=legacy-data-notice]')).toBeNull();
  });

  it('con datos legacy muestra el aviso con el destinatario y no exporta sin aceptar la PII', async () => {
    const { fixture, el, h } = setup({ [LEGACY_KEYS.multitripV4]: '{"trips":[1]}' });
    await settle(fixture);
    const notice = el.querySelector('[data-testid=legacy-data-notice]')!;
    expect(notice.textContent).toContain('Hemos encontrado datos de la versión anterior');
    expect(notice.textContent).toContain('sergio.barrientos@serbaros.com');
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Exportar mis datos'))!
      .click();
    await settle(fixture);
    expect(document.body.textContent).toContain('Este archivo contiene datos personales');
    expect(h.exporter.files).toHaveLength(0);
  });

  it('si ya se cerró con «Empezar de cero», no vuelve a salir', async () => {
    const { fixture, el, h } = setup({ [LEGACY_KEYS.multitripV4]: '{"trips":[1]}' });
    h.notice.dismissedAt = '2026-11-26T10:00:00.000Z';
    await settle(fixture);
    expect(el.querySelector('[data-testid=legacy-data-notice]')).toBeNull();
  });

  it('D-37: solo ofrece borrar tras exportar y pide confirmación antes de borrar', async () => {
    const { fixture, el, h } = setup({ [LEGACY_KEYS.multitripV4]: '{"trips":[1]}' });
    await settle(fixture);
    const findButton = (text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(text));

    expect(findButton('Borrar datos de la versión anterior')).toBeUndefined();
    findButton('Exportar mis datos')!.click();
    await settle(fixture);
    confirmButton('Este archivo contiene datos personales').click();
    await settle(fixture);

    const eraseBtn = findButton('Borrar datos de la versión anterior');
    expect(eraseBtn).toBeDefined();
    eraseBtn!.click();
    await settle(fixture);
    expect(document.body.textContent).toContain('¿Borrar los datos de la versión anterior?');
    expect(h.legacyEraser.calls).toBe(0);

    confirmButton('¿Borrar los datos de la versión anterior?').click();
    await settle(fixture);
    expect(h.legacyEraser.calls).toBe(1);
    expect(el.querySelector('[data-testid=legacy-data-notice]')).toBeNull();
  });
});
