import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ZardEmptyComponent } from '@/shared/components/empty';

/**
 * Página de impresión del informe (`imprimir/viajes/:tripId`, D-49): el PDF sale de imprimir esta página
 * con el CSS de impresión del navegador, sin `window.open` + `document.write` (hexagonal §8.5).
 * Esqueleto del arranque de S06: el contenido llega en la fase 2 (TV1-037).
 */
@Component({
  selector: 'tr-trip-report-print-page',
  imports: [ZardEmptyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-3xl p-4 md:p-6">
      <z-empty
        zTitle="El informe aún no está disponible"
        zDescription="Aquí podrás imprimir o guardar en PDF el informe del viaje."
      />
    </div>
  `,
})
export class TripReportPrintPage {}
