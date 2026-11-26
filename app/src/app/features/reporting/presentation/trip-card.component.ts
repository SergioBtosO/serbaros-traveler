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
  template: `
    @let t = trip();
    @if (variant() === 'recent') {
      <article
        class="bg-card flex h-full flex-col justify-between gap-2.5 rounded-xl border p-3"
        [attr.data-trip-id]="t.id"
      >
        <div>
          <h3 class="truncate text-sm font-bold">{{ t.title || 'Viaje sin título' }}</h3>
          <p class="text-muted-foreground mt-0.5 text-xs">
            {{ dates() }} • {{ t.countryIds.length }} países • {{ t.stops }} paradas
          </p>
        </div>
        <div class="flex items-center justify-between gap-2 border-t pt-2">
          <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400"
            >{{ perPerson() }}/p</span
          >
          <div class="flex items-center gap-1.5">
            <a z-button zType="outline" zSize="sm" [routerLink]="['/viajes', t.id, 'agenda']">
              <ng-icon name="lucideCalendarDays" aria-hidden="true" /> Agenda
            </a>
            <a z-button zSize="sm" [routerLink]="['/viajes', t.id]">Abrir viaje</a>
          </div>
        </div>
      </article>
    } @else {
      <article
        class="bg-card flex h-full flex-col overflow-hidden rounded-2xl border"
        [attr.data-trip-id]="t.id"
      >
        <div class="bg-muted flex flex-col justify-between gap-3 p-3">
          <div class="flex items-center justify-between gap-2">
            <span class="bg-background rounded-full border px-2 py-0.5 text-[11px] font-bold">
              {{ t.countryIds.length }} países • {{ t.stops }} paradas
            </span>
            <div class="flex items-center gap-1">
              <a
                z-button
                zType="ghost"
                zSize="icon-sm"
                title="Editar viaje"
                [attr.aria-label]="'Editar viaje ' + t.title"
                [routerLink]="['/', { outlets: { modal: ['editar-viaje', t.id] } }]"
              >
                <ng-icon name="lucidePencil" aria-hidden="true" />
              </a>
              <button
                z-button
                zType="ghost"
                zSize="icon-sm"
                type="button"
                title="Duplicar viaje"
                [attr.aria-label]="'Duplicar viaje ' + t.title"
                (click)="duplicate.emit(t)"
              >
                <ng-icon name="lucideCopy" aria-hidden="true" />
              </button>
              <button
                z-button
                zType="ghost"
                zSize="icon-sm"
                type="button"
                title="Eliminar viaje"
                [attr.aria-label]="'Eliminar viaje ' + t.title"
                (click)="remove.emit(t)"
              >
                <ng-icon name="lucideTrash2" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div>
            <h3 class="truncate text-base font-extrabold">{{ t.title || 'Viaje sin título' }}</h3>
            <p class="text-muted-foreground text-[11px]">{{ dates() }}</p>
          </div>
        </div>
        <div class="flex flex-1 flex-col justify-between gap-3 p-3.5">
          <div class="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2">
            <span class="truncate text-[11px] font-medium">{{ members() }}</span>
            <a
              z-button
              zType="outline"
              zSize="sm"
              [routerLink]="['/viajes', t.id, 'planificador']"
              [queryParams]="{ seccion: 'integrantes' }"
              >Integrantes</a
            >
          </div>
          <dl class="grid grid-cols-3 gap-1.5 text-center">
            <div class="bg-muted rounded-xl p-1.5">
              <dt class="text-muted-foreground text-[11px] font-semibold uppercase">Distancia</dt>
              <dd class="mt-0.5 text-xs font-bold">{{ km() }} km</dd>
            </div>
            <div class="bg-muted rounded-xl p-1.5">
              <dt class="text-muted-foreground text-[11px] font-semibold uppercase">
                Est. por persona
              </dt>
              <dd class="mt-0.5 truncate text-xs font-bold">{{ perPerson() }}</dd>
            </div>
            <div class="bg-muted rounded-xl p-1.5">
              <dt class="text-muted-foreground text-[11px] font-semibold uppercase">
                Grupo (×{{ t.effectivePeople }})
              </dt>
              <dd class="mt-0.5 truncate text-xs font-bold">{{ group() }}</dd>
            </div>
          </dl>
          <div class="grid grid-cols-2 gap-1.5">
            <a z-button [routerLink]="['/viajes', t.id, 'planificador']">
              <ng-icon name="lucideMap" aria-hidden="true" /> Planificador
            </a>
            <a z-button zType="outline" [routerLink]="['/viajes', t.id, 'reservas']">
              <ng-icon name="lucideCalendarCheck" aria-hidden="true" /> Organizar
            </a>
            <a z-button zType="outline" [routerLink]="['/viajes', t.id, 'agenda']">
              <ng-icon name="lucideCalendarDays" aria-hidden="true" /> Agenda
            </a>
            <a z-button zType="outline" [routerLink]="['/viajes', t.id, 'balance']">
              <ng-icon name="lucideScale" aria-hidden="true" /> Balance
            </a>
          </div>
        </div>
      </article>
    }
  `,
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
