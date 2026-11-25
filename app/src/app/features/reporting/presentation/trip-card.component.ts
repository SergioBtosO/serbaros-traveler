import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TripMetrics } from '../domain/dashboard-summary';

/**
 * Tarjeta de viaje del dashboard (P02, P03). En S02 solo abre el espacio del viaje: editar, duplicar
 * y eliminar (con confirmación, D-21) llegan con trips en S03.
 */
@Component({
  selector: 'tr-trip-card',
  imports: [RouterLink, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = trip();
    <article class="bg-card flex h-full flex-col gap-2 rounded-xl border p-4">
      <h3 class="font-semibold">
        <a class="hover:underline" [routerLink]="['/viajes', t.id]">{{ t.title }}</a>
      </h3>
      @if (t.startDate) {
        <p class="text-muted-foreground text-sm">
          {{ t.startDate | date: 'mediumDate' }}
          @if (t.endDate) {
            – {{ t.endDate | date: 'mediumDate' }}
          }
        </p>
      }
      <p class="text-muted-foreground text-sm">
        {{ t.stops }} {{ t.stops === 1 ? 'parada' : 'paradas' }} · {{ t.nights }} noches ·
        {{ t.distanceKm | number: '1.0-0' }} km · {{ t.travelers }}
        {{ t.travelers === 1 ? 'integrante' : 'integrantes' }}
      </p>
    </article>
  `,
})
export class TripCardComponent {
  readonly trip = input.required<TripMetrics>();
}
