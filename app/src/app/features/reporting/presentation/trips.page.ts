import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
  templateUrl: './trips.page.html',
})
export class TripsPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly welcomeNotice = signal(false);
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
    const router = inject(Router);
    const nav = router.currentNavigation() ?? router.lastSuccessfulNavigation();
    const navState = nav?.extras.state as { welcomed?: boolean } | undefined;
    if (navState?.welcomed) this.welcomeNotice.set(true);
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
