import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarCheck,
  lucideCalendarDays,
  lucideCopy,
  lucideMap,
  lucidePencil,
  lucideScale,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import type { TripMetrics } from '../domain/dashboard-summary';
import { formatTripAmount, membersLabel, tripDateLabel } from './trip-format';

/**
 * Tarjeta de viaje del dashboard (m5, legacy `renderDashboard` l. 9160-9305), en dos variantes:
 * - `recent` (Inicio, P02): título, «fechas • N países • N paradas», €/p, Agenda y Abrir viaje.
 * - `full` (Mis viajes, P03): editar, duplicar y eliminar; integrantes; distancia, estimado por
 *   persona y grupo; Planificador, Organizar, Agenda y Balance.
 * Editar abre el modal M02 de trips por su URL (`editar-viaje/:id` en el outlet `modal`). Duplicar y
 * eliminar se emiten: la página confirma el borrado (D-21) y llama al store.
 */
@Component({
  selector: 'tr-trip-card',
  imports: [RouterLink, NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({
      lucidePencil,
      lucideCopy,
      lucideTrash2,
      lucideMap,
      lucideCalendarCheck,
      lucideCalendarDays,
      lucideScale,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-card.component.html',
})
export class TripCardComponent {
  readonly trip = input.required<TripMetrics>();
  readonly variant = input<'recent' | 'full'>('full');
  readonly duplicate = output<TripMetrics>();
  readonly remove = output<TripMetrics>();

  protected readonly dates = computed(() =>
    tripDateLabel(this.trip().startDate, this.trip().endDate),
  );
  protected readonly members = computed(() =>
    membersLabel(this.trip().travelers, this.trip().membersMin, this.trip().membersMax),
  );
  protected readonly km = computed(() => this.trip().distanceKm.toLocaleString('es-ES'));
  protected readonly perPerson = computed(() =>
    formatTripAmount(this.trip().perPersonEurCents, this.trip().currency),
  );
  protected readonly group = computed(() =>
    formatTripAmount(this.trip().groupTotalEurCents, this.trip().currency),
  );
}
