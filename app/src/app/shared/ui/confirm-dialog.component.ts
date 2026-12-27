import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
} from '@angular/core';
import { ZardAlertDialogImports } from '@/shared/components/alert-dialog';
import { ZardButtonComponent } from '@/shared/components/button';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';

const RETURN_FOCUS_POLL_MS = 50;
const RETURN_FOCUS_TIMEOUT_MS = 10_000;

/**
 * Confirmación de acciones destructivas (D-21: confirmar siempre). Es el patrón único que usan
 * todas las features. Envuelve la variante declarativa de alert-dialog de Zard: el servicio de Zard
 * está prohibido porque pinta la descripción con [innerHTML] (DR-12).
 *
 * Uso: `<tr-confirm-dialog [(visible)]="abierto" title="…" description="…" confirmLabel="…" (confirmed)="…" />`
 */
@Component({
  selector: 'tr-confirm-dialog',
  imports: [...ZardAlertDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <z-alert-dialog [(zVisible)]="visible">
      <z-alert-dialog-header>
        <z-alert-dialog-title [zTitle]="title()" />
        <z-alert-dialog-description [zDescription]="description()" />
      </z-alert-dialog-header>
      <z-alert-dialog-footer>
        <button type="button" z-button zType="outline" z-alert-dialog-close>
          {{ cancelLabel() }}
        </button>
        <button
          type="button"
          z-button
          [zType]="destructive() ? 'destructive' : 'default'"
          data-testid="confirm-dialog-ok"
          (click)="confirm($event)"
        >
          {{ confirmLabel() }}
        </button>
      </z-alert-dialog-footer>
    </z-alert-dialog>
  `,
})
export class ConfirmDialogComponent {
  readonly visible = model(false);
  readonly title = input.required<string>();
  readonly description = input('');
  readonly confirmLabel = input.required<string>();
  readonly cancelLabel = input(COMMON_TEXTS().cancel);
  readonly destructive = input(true);
  /** Se emite solo al pulsar el botón de confirmar. Cancelar o cerrar no emite nada. */
  readonly confirmed = output<void>();

  private readonly document = inject(DOCUMENT);
  /** Elemento con el foco al abrir: normalmente, el botón que pidió la confirmación. */
  private trigger: HTMLElement | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.stopRetry();
        const active = this.document.activeElement;
        this.trigger =
          active instanceof HTMLElement && active !== this.document.body ? active : null;
      });
    });
    inject(DestroyRef).onDestroy(() => this.stopRetry());
  }

  protected confirm(event: Event): void {
    const trigger = this.trigger;
    const ok = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    const panel = ok?.closest<HTMLElement>('[role="alertdialog"], [role="dialog"]') ?? ok;
    this.visible.set(false);
    this.confirmed.emit();
    if (trigger) this.returnFocus(trigger, panel, Date.now() + RETURN_FOCUS_TIMEOUT_MS);
  }

  /**
   * M2 (second review de S04): la acción confirmada suele deshabilitar su botón mientras trabaja
   * (`busy`), y alert-dialog devuelve el foco al cerrar, a los 100 ms. Si el botón sigue
   * deshabilitado, el navegador ignora ese `focus()` y el foco se pierde. Aquí se reintenta hasta
   * que el botón vuelve a estar habilitado, salvo que el foco ya esté en otro sitio.
   */
  private returnFocus(trigger: HTMLElement, panel: HTMLElement | null, deadline: number): void {
    this.retry = null;
    if (!trigger.isConnected || Date.now() > deadline) return;
    const active = this.document.activeElement;
    const closing = !!panel?.isConnected;
    const enabled = !trigger.matches(':disabled');
    // Ya está donde debe, con el diálogo cerrado y el botón habilitado.
    if (active === trigger && enabled && !closing) return;
    const lost = !active || active === this.document.body;
    // Mientras el diálogo se cierra, el foco puede seguir en su panel: se espera.
    const inDialog = !!active && closing && panel.contains(active);
    // Alguien llevó el foco a otro sitio: no se le quita.
    if (!lost && !inDialog && active !== trigger) return;
    if (lost && enabled && !closing) {
      trigger.focus();
      return;
    }
    this.retry = setTimeout(() => this.returnFocus(trigger, panel, deadline), RETURN_FOCUS_POLL_MS);
  }

  private stopRetry(): void {
    if (this.retry !== null) clearTimeout(this.retry);
    this.retry = null;
  }
}
