import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import type { LoadState } from './dashboard.store';

/** Estados de carga y error comunes a las páginas del dashboard. El contenido se proyecta cuando está listo. */
@Component({
  selector: 'tr-load-state',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state()) {
      @case ('loading') {
        <p class="text-muted-foreground py-8 text-center text-sm" role="status">
          Cargando tus viajes…
        </p>
      }
      @case ('error') {
        <div class="flex flex-col items-center gap-3 py-8 text-center" role="alert">
          <p class="text-sm">No se pudieron leer los viajes de este dispositivo.</p>
          <button z-button type="button" zType="outline" (click)="retry.emit()">Reintentar</button>
        </div>
      }
      @default {
        <ng-content />
      }
    }
  `,
})
export class LoadStateComponent {
  readonly state = input.required<LoadState>();
  readonly retry = output<void>();
}
