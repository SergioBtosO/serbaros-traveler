import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { ZardAlertDialogImports } from '@/shared/components/alert-dialog';
import { ZardButtonComponent } from '@/shared/components/button';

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
          (click)="confirm()"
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
  readonly cancelLabel = input('Cancelar');
  readonly destructive = input(true);
  /** Se emite solo al pulsar el botón de confirmar. Cancelar o cerrar no emite nada. */
  readonly confirmed = output<void>();

  protected confirm(): void {
    this.visible.set(false);
    this.confirmed.emit();
  }
}
