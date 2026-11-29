import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import type { FileId } from '@/shared/kernel/domain/ids';
import { AgendaStore } from './agenda.store';

/**
 * Lightbox de la foto de una experiencia (M11). **Punto de integración:** cuando la sesión de fotos
 * (TV1-034) publique `shared/ui/lightbox`, este componente se sustituye por ese (misma entrada: el
 * `FileId` y el título). Mientras tanto, un `z-dialog` con la imagen como `blob:` (ADR-016/017), cuya
 * URL se revoca al cerrar.
 */
@Component({
  selector: 'tr-photo-viewer',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <z-dialog
      [zVisible]="visible()"
      (zVisibleChange)="visible.set($event)"
      zWidth="min(56rem, calc(100vw - 2rem))"
    >
      <z-dialog-header>
        <z-dialog-title [zTitle]="title()" />
      </z-dialog-header>
      @if (url(); as src) {
        <img
          [src]="src"
          [alt]="'Foto: ' + title()"
          class="max-h-[70vh] w-full rounded-lg object-contain"
          data-testid="photo-viewer-image"
        />
      } @else {
        <p role="status" class="text-muted-foreground text-sm">{{ message() }}</p>
      }
      <z-dialog-footer>
        <button z-button type="button" (click)="visible.set(false)">Cerrar</button>
      </z-dialog-footer>
    </z-dialog>
  `,
})
export class PhotoViewerComponent {
  private readonly store = inject(AgendaStore);
  readonly visible = model(false);
  readonly fileId = input<FileId | null>(null);
  readonly title = input('');

  protected readonly url = signal<string | null>(null);
  protected readonly message = signal('Cargando foto…');

  constructor() {
    effect(() => {
      const fileId = this.fileId();
      const open = this.visible();
      this.release();
      if (!open || !fileId) return;
      this.message.set('Cargando foto…');
      void this.store.photo(fileId).then((blob) => {
        if (this.fileId() !== fileId || !this.visible()) return;
        if (!blob) {
          this.message.set('No se encuentra la foto en este dispositivo.');
          return;
        }
        this.url.set(URL.createObjectURL(blob));
      });
    });
    inject(DestroyRef).onDestroy(() => this.release());
  }

  private release(): void {
    untracked(() => {
      const url = this.url();
      if (url) URL.revokeObjectURL(url);
      this.url.set(null);
    });
  }
}
