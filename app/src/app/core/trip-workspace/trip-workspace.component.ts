import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCalendarDays,
  lucideMap,
  lucideScale,
  lucideTicket,
} from '@ng-icons/lucide';
import { GetTripQuery } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TRIP_PHASES } from '../shell/nav-items';

type TripHeader = { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; title: string };

/**
 * Espacio de un viaje con su selector de fases (Planificador, Reservas, Agenda, Balance). Es el destino
 * de los enlaces internos (J24) y de las notificaciones (TV1-019): muestra el título del viaje real y
 * «Editar viaje» (modal M02), o un aviso si el viaje ya no existe. Las fases llegan en S04–S06.
 */
@Component({
  selector: 'tr-trip-workspace',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgIcon],
  viewProviders: [
    provideIcons({ lucideArrowLeft, lucideMap, lucideTicket, lucideCalendarDays, lucideScale }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-workspace.component.html',
})
export default class TripWorkspaceComponent {
  /** Vinculado desde el parámetro `:tripId` (withComponentInputBinding). */
  readonly tripId = input.required<string>();
  protected readonly phases = TRIP_PHASES;
  private readonly getTrip = inject(GetTripQuery);
  protected readonly header = signal<TripHeader>({ kind: 'loading' });
  protected readonly title = () => {
    const h = this.header();
    return h.kind === 'ready' ? h.title : '';
  };

  constructor() {
    // Recarga al cambiar de viaje y tras cada navegación (p. ej. al cerrar el modal de edición M02).
    effect(() => void this.load(this.tripId()));
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => void this.load(this.tripId()));
  }

  private async load(id: string): Promise<void> {
    try {
      const trip = await this.getTrip.execute(id as TripId);
      this.header.set(trip ? { kind: 'ready', title: trip.definition.title } : { kind: 'missing' });
    } catch {
      this.header.set({ kind: 'missing' });
    }
  }
}
