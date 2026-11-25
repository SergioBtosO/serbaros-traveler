import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Finanzas (P04) y Estadísticas (P05) del dashboard. Necesitan presupuestos, rutas y gasto (S04–S06):
 * en S02 muestran su estado vacío. Los textos llegan por los datos de la ruta.
 */
@Component({
  selector: 'tr-pending-module-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-6xl p-4 md:p-6">
      <z-empty [zTitle]="emptyTitle()" [zDescription]="emptyText()" />
    </div>
  `,
})
export class PendingModulePage {
  /** Vinculados desde `data` de la ruta (withComponentInputBinding). */
  readonly emptyTitle = input('');
  readonly emptyText = input('');
}
