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
  template: `
    <div class="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
      <div class="flex flex-wrap items-center gap-3">
        <a
          class="hover:bg-muted inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm"
          routerLink="/viajes"
        >
          <ng-icon name="lucideArrowLeft" aria-hidden="true" /> Volver a Mis viajes
        </a>
        <nav aria-label="Fases del viaje" class="ms-auto">
          <ul class="bg-muted flex gap-1 rounded-lg p-1">
            @for (phase of phases; track phase.path) {
              <li>
                <a
                  class="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm"
                  [routerLink]="['/viajes', tripId(), phase.path]"
                  routerLinkActive="bg-background font-semibold shadow-sm"
                  #rla="routerLinkActive"
                  [attr.aria-current]="rla.isActive ? 'page' : null"
                >
                  <ng-icon [name]="phase.icon" aria-hidden="true" />
                  <span>{{ phase.label }}</span>
                </a>
              </li>
            }
          </ul>
        </nav>
      </div>
      @switch (header().kind) {
        @case ('missing') {
          <div role="alert" class="rounded-xl border border-dashed p-6 text-center">
            <h1 class="font-display text-lg font-bold">Este viaje no existe</h1>
            <p class="text-muted-foreground text-sm">
              Puede que se haya eliminado en este dispositivo.
            </p>
          </div>
        }
        @case ('ready') {
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 class="font-display text-xl font-bold" data-testid="workspace-trip-title">
              {{ title() }}
            </h1>
            <a
              class="hover:bg-muted rounded-md border px-2.5 py-1 text-sm"
              [routerLink]="['/', { outlets: { modal: ['editar-viaje', tripId()] } }]"
              >Editar viaje</a
            >
          </div>
          <router-outlet />
        }
      }
    </div>
  `,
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
