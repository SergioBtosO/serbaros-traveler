import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { reloadOnNavigation } from './modal-links';

/** Dashboard · Estadísticas (P05, TV1-017): 5 KPI globales acumulados de todos los viajes. */
@Component({
  selector: 'tr-statistics-page',
  imports: [DecimalPipe, LoadStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './statistics.page.html',
})
export class StatisticsPage implements OnInit {
  protected readonly store = inject(DashboardStore);

  constructor() {
    reloadOnNavigation(() => this.store.refresh());
  }

  protected compactEur(eurCents: number): string {
    return formatAmount({ amountMinor: eurCents, currency: 'EUR' }, { compact: true });
  }

  ngOnInit(): void {
    void this.store.load();
  }
}
