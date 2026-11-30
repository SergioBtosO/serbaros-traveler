import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideZard } from '@/shared/core/provider/providezard';
import type { FileId } from '@/shared/kernel/domain/ids';
import { AgendaStore } from '../agenda.store';
import {
  AgendaPhotoLightboxComponent,
  MISSING_PHOTO,
  type AgendaPhoto,
} from './agenda-photo-lightbox.component';

const PHOTOS: readonly AgendaPhoto[] = [
  { fileId: 'f1' as FileId, alt: 'Foto: Museo del Prado' },
  { fileId: 'f2' as FileId, alt: 'Foto: Oceanário' },
  { fileId: 'f3' as FileId, alt: 'Foto: Torre de Belém' },
];

@Component({
  imports: [AgendaPhotoLightboxComponent],
  template: `<tr-agenda-photo-lightbox [(open)]="open" [photos]="photos()" [start]="start()" />`,
})
class HostComponent {
  readonly open = signal(false);
  readonly photos = signal<readonly AgendaPhoto[]>(PHOTOS);
  readonly start = signal(1);
}

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
const ALL: Record<string, Blob | null> = { f1: jpeg(), f2: jpeg(), f3: jpeg() };

async function render(stored: Record<string, Blob | null> = ALL) {
  const created: string[] = [];
  const revoked: string[] = [];
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    n += 1;
    const url = `blob:${globalThis.location.origin}/0000000${n}-0000-4000-8000-000000000000`;
    created.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => {
    revoked.push(url);
  });
  const pending: (() => void)[] = [];
  const control = { hold: false };
  const store = {
    photo: (fileId: FileId) =>
      new Promise<Blob | null>((resolve) => {
        const done = () => resolve(stored[fileId] ?? null);
        if (control.hold) pending.push(done);
        else done();
      }),
  };
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [provideZard(), { provide: AgendaStore, useValue: store }],
  });
  const fixture = TestBed.createComponent(HostComponent);
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
  };
  await settle();
  const image = () =>
    document.body.querySelector<HTMLImageElement>('[data-testid="lightbox-image"]');
  const press = async (key: string) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await settle();
  };
  return {
    fixture,
    host: fixture.componentInstance,
    settle,
    image,
    press,
    created,
    revoked,
    control,
    pending,
  };
}

describe('AgendaPhotoLightboxComponent (M11, m4: tr-lightbox + ObjectUrls)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('abre en la foto pedida, como blob:, con su alt, y navega con el teclado', async () => {
    const { host, settle, image, press, fixture } = await render();
    host.open.set(true);
    await settle();
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    expect(image()?.getAttribute('src')).toMatch(/^blob:/);
    expect(image()?.alt).toBe('Foto: Oceanário');
    await press('ArrowRight');
    expect(image()?.alt).toBe('Foto: Torre de Belém');
    await press('Home');
    expect(image()?.alt).toBe('Foto: Museo del Prado');
    fixture.destroy();
  });

  it('al cerrar revoca todas las URLs blob: que creó', async () => {
    const { host, settle, created, revoked, fixture } = await render();
    host.open.set(true);
    await settle();
    expect(created).toHaveLength(3);
    host.open.set(false);
    await settle();
    expect([...revoked].sort()).toEqual([...created].sort());
    expect(document.body.querySelector('[data-testid="lightbox-image"]')).toBeNull();
    fixture.destroy();
  });

  it('al destruirse con el visor abierto revoca las URLs', async () => {
    const { host, settle, created, revoked, fixture } = await render();
    host.open.set(true);
    await settle();
    fixture.destroy();
    expect([...revoked].sort()).toEqual([...created].sort());
  });

  it('una lectura que termina tras cerrar no crea URLs (m4)', async () => {
    const { host, settle, created, control, pending, fixture } = await render();
    control.hold = true;
    host.open.set(true);
    await settle();
    host.open.set(false);
    await settle();
    for (const resolve of pending) resolve();
    await settle();
    expect(created).toEqual([]);
    fixture.destroy();
  });

  it('si el binario ya no está, lo dice en vez de pintar una imagen rota', async () => {
    const { host, settle, image, fixture } = await render({ f1: jpeg(), f2: null, f3: jpeg() });
    host.open.set(true);
    await settle();
    expect(image()).toBeNull();
    expect(document.body.querySelector('figcaption')?.textContent).toContain(MISSING_PHOTO);
    fixture.destroy();
  });

  it('Esc cierra el visor y avisa al dueño (open = false)', async () => {
    const { host, settle, fixture } = await render();
    host.open.set(true);
    await settle();
    const panel = document.body.querySelector('[role="dialog"]')!;
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(host.open()).toBe(false);
    fixture.destroy();
  });
});
