import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import {
  LocalStoreStatus,
  type LocalStoreEvent,
} from '@/shared/kernel/application/local-store-status';

const MESSAGES: Record<LocalStoreEvent, string> = {
  outdated:
    'Traveler se ha actualizado en otra pestaña. Recarga esta página para seguir guardando tus cambios.',
  blocked:
    'Hay otra pestaña de Traveler abierta con una versión anterior. Ciérrala o recárgala para terminar de actualizar.',
};

/**
 * Aviso del shell cuando IndexedDB cambia de versión en otra pestaña (O4). No se recarga solo: el
 * Viajero podría estar escribiendo en un formulario.
 */
@Component({
  selector: 'tr-local-store-banner',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (event(); as e) {
      <div
        role="alert"
        class="bg-destructive/10 text-foreground border-destructive/40 m-3 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm"
      >
        <p class="flex-1">{{ messages[e] }}</p>
        <button z-button zType="outline" zSize="sm" type="button" (click)="reload()">
          Recargar
        </button>
      </div>
    }
  `,
})
export class LocalStoreBannerComponent {
  private readonly document = inject(DOCUMENT);
  protected readonly messages = MESSAGES;
  protected readonly event = signal<LocalStoreEvent | null>(null);

  constructor() {
    const unsubscribe = inject(LocalStoreStatus).subscribe((e) => this.event.set(e));
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  protected reload(): void {
    this.document.location.reload();
  }
}
