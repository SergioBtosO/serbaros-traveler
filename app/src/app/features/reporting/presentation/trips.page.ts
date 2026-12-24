import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch, lucideX } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { ZardEmptyComponent } from '@/shared/components/empty';
import { ZardInputComponent } from '@/shared/components/input';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import { Clock } from '@/shared/kernel/application/clock';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { filterTripsByTitle, type TripMetrics } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { NEW_TRIP_LINK, reloadOnNavigation } from './modal-links';
import { TripCardComponent } from './trip-card.component';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';

/**
 * Dashboard · Mis viajes (P03, TV1-017 y TV1-021): buscador, rejilla de tarjetas con sus acciones y
 * estados vacío y sin coincidencias con los textos del legacy. Eliminar pide confirmación (D-21).
 */
@Component({
  selector: 'tr-trips-page',
  imports: [
    ScrollFadeDirective,
    RouterLink,
    NgIcon,
    ZardButtonComponent,
    ZardCardComponent,
    ZardEmptyComponent,
    ZardInputComponent,
    ConfirmDialogComponent,
    LoadStateComponent,
    TripCardComponent,
  ],
  viewProviders: [provideIcons({ lucideSearch, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trips.page.html',
})
export class TripsPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  private readonly clock = inject(Clock, { optional: true });
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly uploads = inject(UploadedTrips, { optional: true });
  protected readonly welcomeNotice = signal(false);
  protected readonly newTrip = NEW_TRIP_LINK;
  protected readonly query = signal('');
  protected readonly filter = signal<'all' | 'upcoming' | 'draft'>('all');
  protected readonly count = computed(() => this.store.trips().length);
  protected readonly filterCounts = computed(() => {
    const trips = this.store.trips();
    const isDraft = (t: TripMetrics) => t.routeApproved === false || (!t.startDate && !t.endDate);
    const upcoming = trips.filter((t) => !isDraft(t)).length;
    const draft = trips.length - upcoming;
    return { all: trips.length, upcoming, draft };
  });
  protected readonly nextTripSummary = computed(() => {
    const today = this.clock?.today() ?? (new Date().toISOString().slice(0, 10) as LocalDate);
    const dated = this.store
      .trips()
      .filter((t) => t.startDate)
      .sort((a, b) => a.startDate!.localeCompare(b.startDate!));
    const ongoing = dated.find((t) => t.startDate! <= today && (!t.endDate || t.endDate >= today));
    if (ongoing) return 'Tu viaje está en curso';
    const next = dated.find((t) => t.startDate! > today);
    if (!next) return null;
    const diffDays = Math.round(
      (Date.parse(`${next.startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
    );
    if (diffDays <= 0) return 'Tu próxima salida empieza hoy';
    return `Tu próxima salida empieza en ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`;
  });
  protected readonly filtered = computed(() => {
    const today = this.clock?.today() ?? (new Date().toISOString().slice(0, 10) as LocalDate);
    const mode = this.filter();
    const isDraft = (t: TripMetrics) => t.routeApproved === false || (!t.startDate && !t.endDate);
    const byMode = this.store.trips().filter((t) => {
      if (mode === 'upcoming') return !isDraft(t);
      if (mode === 'draft') return isDraft(t);
      return true;
    });
    const priorityOf = (t: TripMetrics): number => {
      if (isDraft(t)) return 2; // borradores (sin fechas o sin ruta aprobada)
      if (t.startDate && t.startDate <= today && (!t.endDate || t.endDate >= today)) return 0; // en curso
      if (t.startDate && t.startDate > today) return 1; // próximos
      return 3; // pasados
    };
    const matched = filterTripsByTitle(byMode, this.query());
    return [...matched].sort((a, b) => {
      const pa = priorityOf(a);
      const pb = priorityOf(b);
      if (pa !== pb) return pa - pb;
      if (pa === 1) return (a.startDate ?? '').localeCompare(b.startDate ?? '');
      if (pa === 3) return (b.startDate ?? '').localeCompare(a.startDate ?? '');
      return 0;
    });
  });
  protected readonly confirmOpen = signal(false);
  private readonly pending = signal<TripMetrics | null>(null);
  protected readonly confirmText = computed(() => {
    const trip = this.pending();
    const title = trip?.title ?? '';
    // Quien pregunta si queda un original es el dispositivo: puede que se subiera desde otro.
    const original = trip && this.uploads?.isReadOnly(trip.id);
    return trip && this.accounts?.has(trip.id)
      ? `Se borrará «${title}» de tu cuenta con todo lo que contiene, también para quienes lo comparten. No se puede deshacer.${original ? ' El original que subiste desde este dispositivo se queda aquí.' : ''}`
      : `Se borrarán «${title}», su plan y sus rutas de este dispositivo. No se puede deshacer. Si quieres conservarlo, exporta antes un respaldo.`;
  });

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

  protected clearFilters(): void {
    this.query.set('');
    this.filter.set('all');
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
