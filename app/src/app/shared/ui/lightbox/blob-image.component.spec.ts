import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BlobImageComponent } from './blob-image.component';

const ORIGIN = globalThis.location.origin;

@Component({
  imports: [BlobImageComponent],
  template: `@if (shown()) {
    <tr-blob-image [blob]="blob()" alt="Portada" imageClass="size-full" />
  }`,
})
class HostComponent {
  readonly blob = signal<Blob | null>(null);
  readonly shown = signal(true);
}

function stubUrls(origin = ORIGIN) {
  const created: string[] = [];
  const revoked: string[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:${origin}/0000000${created.length + 1}-0000-4000-8000-000000000000`;
    created.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
  return { created, revoked };
}

async function render() {
  TestBed.configureTestingModule({ imports: [HostComponent] });
  const fixture = TestBed.createComponent(HostComponent);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const img = () => fixture.nativeElement.querySelector('img') as HTMLImageElement | null;
  return { fixture, host: fixture.componentInstance, settle, img };
}

describe('BlobImageComponent (RN-07, ADR-016)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('sin binario no pinta nada', async () => {
    stubUrls();
    const { img } = await render();
    expect(img()).toBeNull();
  });

  it('pinta el binario como blob: y revoca la URL al cambiarlo, al quitarlo y al destruirse', async () => {
    const { created, revoked } = stubUrls();
    const { host, settle, img } = await render();

    host.blob.set(new Blob(['a'], { type: 'image/jpeg' }));
    await settle();
    expect(img()?.getAttribute('src')).toBe(created[0]);
    expect(img()?.alt).toBe('Portada');
    expect(img()?.className).toBe('size-full');

    host.blob.set(new Blob(['b'], { type: 'image/jpeg' }));
    await settle();
    expect(img()?.getAttribute('src')).toBe(created[1]);
    expect(revoked).toEqual([created[0]]);

    host.blob.set(null);
    await settle();
    expect(img()).toBeNull();
    expect(revoked).toEqual([created[0], created[1]]);

    host.blob.set(new Blob(['c'], { type: 'image/jpeg' }));
    await settle();
    host.shown.set(false);
    await settle();
    expect(revoked).toEqual(created);
  });

  it('si la imagen no decodifica, la quita en vez de enseñar el icono roto', async () => {
    stubUrls();
    const { host, settle, img } = await render();
    host.blob.set(new Blob(['roto'], { type: 'image/jpeg' }));
    await settle();
    img()!.dispatchEvent(new Event('error'));
    await settle();
    expect(img()).toBeNull();
  });

  it('no pinta una URL que no sea del propio origen (ADR-016)', async () => {
    stubUrls('https://ajeno.example');
    const { host, settle, img } = await render();
    host.blob.set(new Blob(['a'], { type: 'image/jpeg' }));
    await settle();
    expect(img()).toBeNull();
  });
});
