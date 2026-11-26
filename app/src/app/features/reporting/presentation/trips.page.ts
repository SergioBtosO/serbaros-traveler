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
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { filterTripsByTitle, type TripMetrics } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { NEW_TRIP_LINK, reloadOnNavigation } from './modal-links';
import { TripCardComponent } from './trip-card.component';

/**
 * Dashboard · Mis viajes (P03, TV1-017 y TV1-021): buscador, rejilla de tarjetas con sus acciones y
 * estados vacío y sin coincidencias con los textos del legacy. Eliminar pide confirmación (D-21).
 */
@Component({
  selector: 'tr-trips-page',
  imports: [
    RouterLink,
    ZardButtonComponent,
    ZardEmptyComponent,
    ZardInputComponent,
    ConfirmDialogComponent,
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
        <a z-button [routerLink]="newTrip">Nuevo viaje</a>
      </div>

      <p
        aria-live="polite"
        data-testid="trips-notice"
        class="text-sm"
        [class.text-destructive]="store.notice()?.error"
      >
        {{ store.notice()?.text }}
      </p>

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
        }
        @if (filtered().length) {
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (trip of filtered(); track trip.id) {
              <li>
                <tr-trip-card
                  [trip]="trip"
                  (duplicate)="store.duplicate($event.id)"
                  (remove)="askRemove($event)"
                />
              </li>
            }
          </ul>
        } @else {
          <z-empty
            [zTitle]="count() > 0 ? 'Sin coincidencias' : 'Empieza tu primer viaje'"
            zDescription="Define título, fechas, integrantes y presupuesto estimado para abrir el Planificador."
          />
          <div class="flex justify-center">
            <a z-button [routerLink]="newTrip">+ Nuevo viaje</a>
          </div>
        }
      </tr-load-state>
    </div>

    <tr-confirm-dialog
      [(visible)]="confirmOpen"
      title="¿Eliminar este viaje?"
      [description]="confirmText()"
      confirmLabel="Eliminar viaje"
      [destructive]="true"
      (confirmed)="remove()"
    />
  `,
})
export class TripsPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly newTrip = NEW_TRIP_LINK;
  protected readonly query = signal('');
  protected readonly count = computed(() => this.store.trips().length);
  protected readonly filtered = computed(() =>
    filterTripsByTitle(this.store.trips(), this.query()),
  );
  protected readonly confirmOpen = signal(false);
  private readonly pending = signal<TripMetrics | null>(null);
  protected readonly confirmText = computed(
    () =>
      `Se borrarán «${this.pending()?.title ?? ''}», su plan y sus rutas de este dispositivo. No se puede deshacer. Si quieres conservarlo, exporta antes un respaldo.`,
  );

  constructor() {
    reloadOnNavigation(() => this.store.refresh());
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected askRemove(trip: TripMetrics): void {
    this.pending.set(trip);
    this.confirmOpen.set(true);
  }

  protected async remove(): Promise<void> {
    const trip = this.pending();
    if (trip) await this.store.remove(trip.id);
    this.pending.set(null);
  }
}
