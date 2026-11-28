import { DestroyRef, Injectable, inject } from '@angular/core';

/**
 * URLs `blob:` con dueño (ADR-016, ADR-017). Cada componente que pinta adjuntos se provee una
 * instancia (`providers: [ObjectUrls]`): `create` da la URL de un `Blob` de `FileStorage`, `revoke`
 * la libera al cambiar de imagen y, al destruirse el componente, se revocan todas las que queden.
 * Así no se filtra memoria ni queda viva una URL que apunte a un adjunto borrado.
 */
@Injectable()
export class ObjectUrls {
  private readonly urls = new Set<string>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokeAll());
  }

  create(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.urls.add(url);
    return url;
  }

  /** Idempotente; ignora las URLs que no creó esta instancia. */
  revoke(url: string | null | undefined): void {
    if (!url || !this.urls.delete(url)) return;
    URL.revokeObjectURL(url);
  }

  revokeAll(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  /** Cuántas URLs siguen vivas (para tests y diagnóstico). */
  get size(): number {
    return this.urls.size;
  }
}
