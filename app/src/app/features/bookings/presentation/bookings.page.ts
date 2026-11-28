import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Fase «Reservas» del viaje (`viajes/:tripId/reservas`, P15–P20). Esqueleto del arranque de S05: la
 * puerta de aprobación (TV1-031) y las partidas (TV1-032) llegan en la fase 2.
 */
@Component({
  selector: 'tr-bookings-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <z-empty
        zTitle="Aún no hay reservas"
        zDescription="Aprueba la ruta, el presupuesto y el grupo para empezar a reservar."
      />
    </div>
  `,
})
export class BookingsPage {}
