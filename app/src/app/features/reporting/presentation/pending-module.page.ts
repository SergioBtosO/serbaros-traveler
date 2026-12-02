import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Estadísticas (P05) del dashboard: muestra su estado vacío hasta que llegue la página (Finanzas, P04,
 * ya tiene la suya desde S06). Los textos llegan por los datos de la ruta.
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
