import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { isSafeImageUrl } from './safe-image-url';

/** Imagen del visor. `alt` es obligatorio: describe la foto para los lectores de pantalla. */
export interface LightboxImage {
  readonly url: string;
  readonly alt: string;
  readonly caption?: string;
}

/**
 * Visor de imágenes (TV1-034) sobre `<z-dialog>` declarativo de Zard, que ya da foco atrapado, Esc,
 * cierre por la máscara y devolución del foco al botón que lo abrió. Añade la navegación con
 * ← → Inicio Fin, un contador que se anuncia y el `alt` de cada imagen.
 * Solo pinta URLs `blob:` del propio origen o recursos del origen (ADR-016); las demás se sustituyen
 * por un aviso. No crea ni revoca URLs: eso es de quien las crea (`ObjectUrls`).
 *
 * Uso: `<tr-lightbox [images]="fotos" [(open)]="abierto" [(index)]="actual" label="Fotos de Kioto" />`
 */
@Component({
  selector: 'tr-lightbox',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lightbox.component.html',
  styleUrl: './lightbox.component.css',
  // El panel de Zard va en un overlay fuera de este host, y al abrir el foco cae en su botón de
  // cerrar: las flechas se escuchan en el documento, solo mientras el visor está abierto.
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class LightboxComponent {
  readonly images = input.required<readonly LightboxImage[]>();
  readonly open = model(false);
  readonly index = model(0);
  /** Título accesible del visor: no se ve, lo anuncia el lector de pantalla. */
  readonly label = input('Visor de imágenes');

  protected readonly count = computed(() => this.images().length);
  protected readonly position = computed(() => {
    const count = this.count();
    return count === 0 ? 0 : Math.min(Math.max(Math.trunc(this.index()) || 0, 0), count - 1);
  });
  protected readonly current = computed<LightboxImage | null>(
    () => this.images()[this.position()] ?? null,
  );
  protected readonly safeUrl = computed(() => {
    const url = this.current()?.url ?? '';
    return isSafeImageUrl(url) ? url : null;
  });
  protected readonly hasMany = computed(() => this.count() > 1);

  constructor() {
    // Si la lista se acorta (se borró una foto), el índice no se sale de ella.
    effect(() => {
      const position = this.position();
      untracked(() => {
        if (this.index() !== position) this.index.set(position);
      });
    });
  }

  protected previous(): void {
    this.go(this.position() - 1);
  }

  protected next(): void {
    this.go(this.position() + 1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.open() || !this.hasMany() || event.defaultPrevented) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => this.previous(),
      ArrowRight: () => this.next(),
      Home: () => this.go(0),
      End: () => this.go(this.count() - 1),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  /** Circular, como los visores habituales: tras la última vuelve a la primera. */
  private go(target: number): void {
    const count = this.count();
    if (count === 0) return;
    this.index.set(((target % count) + count) % count);
  }
}
