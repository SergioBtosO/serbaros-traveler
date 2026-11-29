import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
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
import { BlobImageComponent } from '@/shared/ui/lightbox/blob-image.component';
import { TripCoverSource } from '../application/trip-cover-source';
import type { TripMetrics } from '../domain/dashboard-summary';
import { formatTripAmount, membersLabel, tripDateLabel } from './trip-format';

/**
 * Tarjeta de viaje del dashboard (m5, legacy `renderDashboard` l. 9160-9305), en dos variantes:
 * - `recent` (Inicio, P02): título, «fechas • N países • N paradas», €/p, Agenda y Abrir viaje.
 * - `full` (Mis viajes, P03): editar, duplicar y eliminar; integrantes; distancia, estimado por
 *   persona y grupo; Planificador, Organizar, Agenda y Balance.
 * Editar abre el modal M02 de trips por su URL (`editar-viaje/:id` en el outlet `modal`). Duplicar y
 * eliminar se emiten: la página confirma el borrado (D-21) y llama al store.
 * La variante `full` lleva la portada (RN-07) de fondo en la cabecera, como el legacy (l. 9224); se
 * vuelve a leer cuando cambia `updatedAt`, es decir, tras editar el viaje.
 */
@Component({
  selector: 'tr-trip-card',
  imports: [RouterLink, NgIcon, ZardButtonComponent, BlobImageComponent],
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

  private readonly covers = inject(TripCoverSource);
  protected readonly cover = signal<Blob | null>(null);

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
  private readonly coverKey = computed(() =>
    this.variant() === 'full' ? `${this.trip().id}@${this.trip().updatedAt}` : null,
  );

  constructor() {
    effect((onCleanup) => {
      const key = this.coverKey();
      if (key === null) {
        this.cover.set(null);
        return;
      }
      // Si la lectura termina después de otro cambio de viaje o de destruir la tarjeta, se descarta.
      let stale = false;
      onCleanup(() => (stale = true));
      void this.covers.cover(this.trip().id).then(
        (blob) => !stale && this.cover.set(blob),
        () => !stale && this.cover.set(null),
      );
    });
  }
}
