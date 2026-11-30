import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Fase «Balance» del viaje (`viajes/:tripId/balance`). Esqueleto del arranque de S06: gastos, saldos,
 * pagos y liquidación (TV1-035) y fondo común y grupos (TV1-036) llegan en la fase 2.
 */
@Component({
  selector: 'tr-balance-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <z-empty
        zTitle="Aún no hay gastos"
        zDescription="Cuando haya reservas pagadas o gastos, aquí verás quién debe a quién."
      />
    </div>
  `,
})
export class BalancePage {}
