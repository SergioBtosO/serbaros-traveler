import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircle, lucideCircleCheck, lucideRocket } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { GATE_CHECKS, type GateCheck } from '../domain/booking-gate';
import { CHECK_COPY } from './booking-labels';
import { BookingsStore } from './bookings.store';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Puerta «Aprobación antes de reservar» (P15, legacy l. 3028-3110). Cada requisito se marca a mano.
 * Aprobar no exige 3/3 (**D-42**): si falta alguno, un diálogo dice cuáles antes de aprobar.
 */
@Component({
  selector: 'tr-gate-panel',
  imports: [ConfirmDialogComponent, NgIcon, RouterLink, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideCircle, lucideCircleCheck, lucideRocket })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gate-panel.component.html',
})
export class GatePanelComponent {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BookingsStore);
  readonly tripId = input.required<string>();
  protected readonly checks = GATE_CHECKS;
  protected readonly copy = CHECK_COPY;
  protected readonly confirmOpen = signal(false);
  protected readonly datesWarning = signal(false);

  /** Texto del diálogo de D-42: qué requisitos faltan. */
  protected readonly missingText = computed(() => {
    const missing = this.store.missing().map((c) => `«${CHECK_COPY[c].label.slice(3)}»`);
    const list =
      missing.length > 1 ? `${missing.slice(0, -1).join(', ')} y ${missing.at(-1)}` : missing[0];
    return `Falta${missing.length > 1 ? 'n' : ''} ${list}. Al aprobar se marcarán los tres y, si aún no hay reservas, se generarán desde la ruta de agenda.`;
  });

  protected badge(check: GateCheck): string {
    if (check === 'routeApproved') {
      return `${this.store.stops().length} paradas • ${this.store.legs()} tramos`;
    }
    if (check === 'budgetApproved') return `${formatAmount(this.store.estimatePerPerson())} / pers`;
    return `${this.store.confirmedCount()} confirmados`;
  }

  /** Con varias rutas, el texto nombra la de agenda (legacy l. 13548-13551). */
  protected description(check: GateCheck): string {
    const plan = this.store.plan();
    if (check === 'routeApproved' && plan) {
      return `Ruta elegida: «${plan.routeName}». Verifica sus paradas, noches y transportes.`;
    }
    return CHECK_COPY[check].description;
  }

  protected link(check: GateCheck): string[] {
    return ['/viajes', this.tripId(), ...CHECK_COPY[check].link];
  }

  protected approve(): void {
    if (!this.store.hasDates()) {
      this.datesWarning.set(true);
      return;
    }
    this.datesWarning.set(false);
    if (this.store.missing().length) this.confirmOpen.set(true);
    else void this.store.approve();
  }
}
