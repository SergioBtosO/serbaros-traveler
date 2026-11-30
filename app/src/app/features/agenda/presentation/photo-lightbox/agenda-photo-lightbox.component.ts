import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import type { FileId } from '@/shared/kernel/domain/ids';
import { LightboxComponent, type LightboxImage } from '@/shared/ui/lightbox/lightbox.component';
import { ObjectUrls } from '@/shared/ui/lightbox/object-urls';
import { AgendaStore } from '../agenda.store';

/** Una foto de la agenda para el visor: el binario está en `FileStorage` (ADR-017). */
export interface AgendaPhoto {
  readonly fileId: FileId;
  /** Describe la foto para los lectores de pantalla (p. ej. «Foto: Museo del Prado»). */
  readonly alt: string;
}

export const MISSING_PHOTO = 'No se encuentra la foto en este dispositivo.';

/**
 * Visor de las fotos de la agenda (M11, RN-50) sobre `<tr-lightbox>` de `shared/ui/lightbox`: foco
 * atrapado, Esc, devolución del foco y ← → Inicio Fin entre las fotos del viaje. Al abrir lee los
 * binarios y crea sus URLs `blob:` con `ObjectUrls`; al cerrar o destruirse se revocan todas, y una
 * lectura que termina tarde no crea ninguna (ADR-016, ADR-017). Sustituye al visor provisional de S05.
 */
@Component({
  selector: 'tr-agenda-photo-lightbox',
  imports: [LightboxComponent],
  providers: [ObjectUrls],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tr-lightbox
      [images]="images()"
      [open]="shown()"
      (openChange)="onOpenChange($event)"
      [(index)]="index"
      label="Fotos de la agenda"
    />
  `,
})
export class AgendaPhotoLightboxComponent {
  private readonly store = inject(AgendaStore);
  private readonly urls = inject(ObjectUrls);

  readonly open = model(false);
  /** Fotos del viaje en el orden del calendario. */
  readonly photos = input<readonly AgendaPhoto[]>([]);
  /** Posición de la foto con la que se abre. */
  readonly start = input(0);

  protected readonly images = signal<readonly LightboxImage[]>([]);
  protected readonly index = signal(0);
  /** El diálogo se abre cuando las fotos ya están leídas, para no enseñar «No hay imágenes». */
  protected readonly shown = signal(false);
  private ticket = 0;

  constructor() {
    effect(() => {
      const open = this.open();
      const photos = this.photos();
      const start = this.start();
      untracked(() => void this.load(open, photos, start));
    });
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.open.set(false);
  }

  private async load(open: boolean, photos: readonly AgendaPhoto[], start: number): Promise<void> {
    const ticket = ++this.ticket;
    this.release();
    if (!open || photos.length === 0) return;
    const blobs = await Promise.all(photos.map((photo) => this.store.photo(photo.fileId)));
    // Otra apertura o un cierre llegó antes: no se crea ninguna URL que nadie vaya a revocar.
    if (ticket !== this.ticket) return;
    this.images.set(
      photos.map((photo, i) => {
        const blob = blobs[i];
        return blob
          ? { url: this.urls.create(blob), alt: photo.alt }
          : { url: '', alt: photo.alt, caption: MISSING_PHOTO };
      }),
    );
    this.index.set(start);
    this.shown.set(true);
  }

  private release(): void {
    this.shown.set(false);
    this.urls.revokeAll();
    this.images.set([]);
  }
}
