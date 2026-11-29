import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { ObjectUrls } from './object-urls';
import { isSafeImageUrl } from './safe-image-url';

/**
 * Pinta un `Blob` de `FileStorage` (portadas, fotos) con una URL `blob:` propia (ADR-016, ADR-017):
 * la crea al recibir el binario, la revoca al cambiarlo o quitarlo y, al destruirse, `ObjectUrls`
 * revoca la que quede. Si la imagen no decodifica, desaparece en vez de enseñar el icono roto.
 * Por defecto es decorativa (`alt=""`): en tarjetas y cabeceras el título ya está al lado.
 */
@Component({
  selector: 'tr-blob-image',
  providers: [ObjectUrls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (url(); as src) {
      <img
        [src]="src"
        [alt]="alt()"
        [class]="imageClass()"
        data-testid="blob-image"
        decoding="async"
        (error)="url.set(null)"
      />
    }
  `,
})
export class BlobImageComponent {
  readonly blob = input<Blob | null>(null);
  readonly alt = input('');
  readonly imageClass = input('');

  private readonly urls = inject(ObjectUrls);
  protected readonly url = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const blob = this.blob();
      if (!blob) {
        this.url.set(null);
        return;
      }
      const created = this.urls.create(blob);
      this.url.set(isSafeImageUrl(created) ? created : null);
      onCleanup(() => this.urls.revoke(created));
    });
  }
}
