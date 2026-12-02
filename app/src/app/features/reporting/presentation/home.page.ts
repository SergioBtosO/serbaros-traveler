import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ZardButtonComponent } from '@/shared/components/button';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { NEW_TRIP_LINK, reloadOnNavigation } from './modal-links';
import { TripCardComponent } from './trip-card.component';

/** Dashboard · Inicio (P02, TV1-017): 5 KPI globales, viajes recientes y accesos a los módulos. */
@Component({
  selector: 'tr-home-page',
  imports: [RouterLink, DecimalPipe, ZardButtonComponent, LoadStateComponent, TripCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
})
export class HomePage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly welcomeNotice = signal(false);
  protected readonly newTrip = NEW_TRIP_LINK;
  protected readonly modules = [
    { path: '/viajes', title: 'Viajes', text: 'Lista de viajes y acceso al Planificador' },
    { path: '/finanzas', title: 'Finanzas', text: 'Presupuestos, metas y gasto grupal' },
    {
      path: '/estadisticas',
      title: 'Estadísticas',
      text: 'Países acumulados y medios de transporte',
    },
  ] as const;

  constructor() {
    const router = inject(Router);
    const nav = router.currentNavigation() ?? router.lastSuccessfulNavigation();
    const navState = nav?.extras.state as { welcomed?: boolean } | undefined;
    if (navState?.welcomed) this.welcomeNotice.set(true);
    reloadOnNavigation(() => this.store.refresh());
  }

  protected compactEur(eurCents: number): string {
    return formatAmount({ amountMinor: eurCents, currency: 'EUR' }, { compact: true });
  }

  ngOnInit(): void {
    void this.store.load();
  }
}
