import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Página provisional para destinos que construyen sprints posteriores (creación de viajes en S03,
 * fases del viaje en S04–S06). El texto llega por `data.pending` de la ruta.
 */
@Component({
  selector: 'tr-placeholder-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <z-empty zTitle="Todavía no disponible" [zDescription]="pending()" />
    </div>
  `,
})
export default class PlaceholderPageComponent {
  /** Vinculado desde `data.pending` de la ruta (withComponentInputBinding). */
  readonly pending = input('Esta vista se construye en un sprint posterior.');
}
