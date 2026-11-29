import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideZard } from '@/shared/core/provider/providezard';
import { LightboxComponent, type LightboxImage } from './lightbox.component';
import { ObjectUrls } from './object-urls';
import { isSafeImageUrl } from './safe-image-url';

const ORIGIN = globalThis.location.origin;
const blobUrl = (n: number) => `blob:${ORIGIN}/0000000${n}-0000-4000-8000-000000000000`;

@Component({
  imports: [LightboxComponent],
  template: `<tr-lightbox [images]="images()" [(open)]="open" [(index)]="index" label="Fotos" />`,
})
class HostComponent {
  readonly images = signal<readonly LightboxImage[]>([
    { url: blobUrl(1), alt: 'Templo al amanecer', caption: 'Kioto' },
    { url: blobUrl(2), alt: 'Mercado de Nishiki' },
    { url: blobUrl(3), alt: 'Bambú de Arashiyama' },
  ]);
  readonly open = signal(true);
  readonly index = signal(0);
}

async function render() {
  TestBed.configureTestingModule({ imports: [HostComponent], providers: [provideZard()] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const image = () =>
    document.body.querySelector<HTMLImageElement>('[data-testid="lightbox-image"]');
  const byTestId = (id: string) =>
    document.body.querySelector<HTMLElement>(`[data-testid="lightbox-${id}"]`);
  const press = async (key: string) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await settle();
  };
  return { fixture, host: fixture.componentInstance, settle, image, byTestId, press };
}

describe('LightboxComponent (TV1-034, ADR-016)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('abre un diálogo con título accesible y pinta la imagen con su alt y su pie', async () => {
    const { fixture, image } = await render();
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(image()?.getAttribute('src')).toBe(blobUrl(1));
    expect(image()?.alt).toBe('Templo al amanecer');
    expect(document.body.querySelector('figcaption')?.textContent).toContain('Kioto');
    fixture.destroy();
  });

  it('navega con los botones y con ← → Inicio Fin, de forma circular, y anuncia la posición', async () => {
    const { fixture, host, image, byTestId, press, settle } = await render();
    expect(byTestId('announcement')?.getAttribute('aria-live')).toBe('polite');
    expect(
      document.body.querySelector('[data-testid="lightbox"]')?.getAttribute('aria-roledescription'),
    ).toBe('carrusel');
    expect(byTestId('counter')?.textContent?.trim()).toBe('1 de 3');

    byTestId('next')!.click();
    await settle();
    expect(image()?.alt).toBe('Mercado de Nishiki');
    expect(byTestId('counter')?.textContent?.trim()).toBe('2 de 3');
    expect(byTestId('announcement')?.textContent?.trim()).toBe('2 de 3: Mercado de Nishiki');

    await press('ArrowRight');
    expect(host.index()).toBe(2);
    await press('ArrowRight');
    expect(host.index()).toBe(0);
    await press('ArrowLeft');
    expect(host.index()).toBe(2);
    await press('Home');
    expect(host.index()).toBe(0);
    await press('End');
    expect(image()?.alt).toBe('Bambú de Arashiyama');
    expect(byTestId('previous')?.getAttribute('aria-label')).toBe('Imagen anterior');
    fixture.destroy();
  });

  it('las flechas no hacen nada con el visor cerrado', async () => {
    const { fixture, host, press, settle } = await render();
    host.open.set(false);
    await settle();
    await press('ArrowRight');
    expect(host.index()).toBe(0);
    fixture.destroy();
  });

  it('Esc cierra el visor', async () => {
    const { fixture, host, settle } = await render();
    const panel = document.body.querySelector('[role="dialog"]')!;
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(host.open()).toBe(false);
    fixture.destroy();
  });

  it('con una sola imagen no hay navegación ni contador', async () => {
    const { fixture, host, byTestId, settle } = await render();
    host.images.set([{ url: blobUrl(1), alt: 'Única' }]);
    await settle();
    expect(byTestId('next')).toBeNull();
    expect(byTestId('counter')).toBeNull();
    expect(byTestId('announcement')?.textContent?.trim()).toBe('');
    expect(
      document.body.querySelector('[data-testid="lightbox"]')?.hasAttribute('aria-roledescription'),
    ).toBe(false);
    fixture.destroy();
  });

  it('si la lista se acorta, el índice vuelve a una imagen que existe', async () => {
    const { fixture, host, image, settle } = await render();
    host.index.set(2);
    await settle();
    host.images.set(host.images().slice(0, 1));
    await settle();
    expect(host.index()).toBe(0);
    expect(image()?.alt).toBe('Templo al amanecer');
    fixture.destroy();
  });

  it('no pinta data:, javascript: ni hosts ajenos (ADR-016)', async () => {
    const { fixture, host, image, byTestId, settle } = await render();
    for (const url of [
      'data:image/png;base64,AAAA',
      'javascript:alert(1)',
      'https://evil.example/x.jpg',
      'blob:https://evil.example/0000',
    ]) {
      host.images.set([{ url, alt: 'x' }]);
      await settle();
      expect(image()).toBeNull();
      expect(byTestId('blocked')?.getAttribute('role')).toBe('alert');
    }
    fixture.destroy();
  });
});

describe('isSafeImageUrl', () => {
  it.each([
    [blobUrl(1), true],
    ['/assets/brand/logo.png', true],
    [`${ORIGIN}/assets/x.png`, true],
    ['data:image/png;base64,AAAA', false],
    ['javascript:alert(1)', false],
    ['https://evil.example/x.jpg', false],
    ['blob:https://evil.example/0000', false],
    ['blob:no-es-una-url', false],
    ['', false],
  ])('%s → %s', (url, expected) => {
    expect(isSafeImageUrl(url)).toBe(expected);
  });

  it('sin origen conocido (about:blank, file:) no admite nada', () => {
    expect(isSafeImageUrl(blobUrl(1), 'null')).toBe(false);
  });
});

describe('ObjectUrls', () => {
  it('revoca solo las suyas, de una en una o todas al destruirse el inyector', () => {
    const created: string[] = [];
    const revoked: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      const url = blobUrl(created.length + 1);
      created.push(url);
      return url;
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));

    TestBed.configureTestingModule({ providers: [ObjectUrls] });
    const urls = TestBed.inject(ObjectUrls);
    const a = urls.create(new Blob(['a']));
    const b = urls.create(new Blob(['b']));
    urls.revoke(a);
    urls.revoke(a);
    urls.revoke('blob:ajena');
    expect(revoked).toEqual([a]);
    expect(urls.size).toBe(1);

    TestBed.resetTestingModule();
    expect(revoked).toEqual([a, b]);
    // Una lectura que termina tras destruirse el dueño no deja la URL viva.
    const late = urls.create(new Blob(['tarde']));
    expect(revoked).toEqual([a, b, late]);
    expect(urls.size).toBe(0);
    vi.restoreAllMocks();
  });
});
