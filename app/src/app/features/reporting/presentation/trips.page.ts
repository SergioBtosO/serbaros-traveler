import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardEmptyComponent } from '@/shared/components/empty';
import { ZardInputComponent } from '@/shared/components/input';
import { filterTripsByTitle } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { TripCardComponent } from './trip-card.component';

/** Dashboard · Mis viajes (P03, TV1-017): buscador, rejilla de tarjetas y estados vacío y sin coincidencias. */
@Component({
  selector: 'tr-trips-page',
  imports: [
    RouterLink,
    ZardButtonComponent,
    ZardEmptyComponent,
    ZardInputComponent,
    LoadStateComponent,
    TripCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
      <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p class="text-muted-foreground text-sm">
          <span class="text-foreground font-semibold"
            >{{ count() }} {{ count() === 1 ? 'viaje' : 'viajes' }}</span
          >
          · Selecciona un viaje o crea uno nuevo para abrir el Planificador (Mapa, Definición,
          Rutas, Integrantes y Presupuesto).
        </p>
        <a z-button routerLink="/viajes/nuevo">Nuevo viaje</a>
      </div>

      <tr-load-state [state]="store.state()" (retry)="store.load()">
        @if (count() > 0) {
          <div class="flex flex-col gap-1">
            <label for="dash-trips-search" class="sr-only">Buscar viajes</label>
            <input
              z-input
              id="dash-trips-search"
              type="search"
              placeholder="Buscar viajes"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
            />
          </div>
          @if (filtered().length) {
            <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              @for (trip of filtered(); track trip.id) {
                <li><tr-trip-card [trip]="trip" /></li>
              }
            </ul>
          } @else {
            <z-empty
              zTitle="Sin coincidencias"
              zDescription="Ningún viaje coincide con la búsqueda."
            />
          }
        } @else {
          <z-empty zTitle="Empieza tu primer viaje" zDescription="Aún no tienes viajes creados." />
        }
      </tr-load-state>
    </div>
  `,
})
export class TripsPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly query = signal('');
  protected readonly count = computed(() => this.store.trips().length);
  protected readonly filtered = computed(() =>
    filterTripsByTitle(this.store.trips(), this.query()),
  );

  ngOnInit(): void {
    void this.store.load();
  }
}
