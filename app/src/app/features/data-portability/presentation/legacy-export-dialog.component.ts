import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { LEGACY_DUMP_RECIPIENT } from '../domain/legacy-dump';

/**
 * Aviso de datos personales antes de exportar los datos de la versión anterior (D-30, ADR-007): la
 * copia es completa e incluye documento, fecha de nacimiento, teléfono y correo de los integrantes,
 * y solo debe enviarse a Serbaros. Uso: `<tr-legacy-export-dialog #d (confirmed)="…" />` y `d.open()`.
 */
@Component({
  selector: 'tr-legacy-export-dialog',
  imports: [ConfirmDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tr-confirm-dialog
      [(visible)]="visible"
      title="Este archivo contiene datos personales"
      [description]="description"
      confirmLabel="Entendido, descargar"
      [destructive]="false"
      (confirmed)="confirmed.emit()"
    />
  `,
})
export class LegacyExportDialogComponent {
  readonly confirmed = output<void>();
  protected readonly visible = signal(false);
  protected readonly description =
    'Es una copia completa de tus datos de la versión anterior e incluye los datos personales de ' +
    'los integrantes de tus viajes (documento, fecha de nacimiento, teléfono y correo). Envíalo solo a ' +
    `${LEGACY_DUMP_RECIPIENT}, que lo usará para cargar tus viajes en la nueva versión.`;

  open(): void {
    this.visible.set(true);
  }
}
