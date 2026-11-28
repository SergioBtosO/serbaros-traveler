import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Fase «Agenda» del viaje (`viajes/:tripId/agenda`, P21–P24). Esqueleto del arranque de S05: el
 * calendario (TV1-033) y las experiencias con foto (TV1-034) llegan en la fase 2.
 */
@Component({
  selector: 'tr-agenda-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <z-empty
        zTitle="La agenda está vacía"
        zDescription="Cuando la ruta tenga paradas y fechas, aquí verás cada día del viaje."
      />
    </div>
  `,
})
export class AgendaPage {}
