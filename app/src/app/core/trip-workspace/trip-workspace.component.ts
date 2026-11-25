import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCalendarDays,
  lucideMap,
  lucideScale,
  lucideTicket,
} from '@ng-icons/lucide';
import { TRIP_PHASES } from '../shell/nav-items';

/**
 * Espacio de un viaje con su selector de fases (Planificador, Reservas, Agenda, Balance). En S02 es el
 * destino de los enlaces internos (J24): las fases llegan en S04–S06 con planning, bookings, agenda y finance.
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
      <router-outlet />
    </div>
  `,
})
export default class TripWorkspaceComponent {
  /** Vinculado desde el parámetro `:tripId` (withComponentInputBinding). */
  readonly tripId = input.required<string>();
  protected readonly phases = TRIP_PHASES;
}
