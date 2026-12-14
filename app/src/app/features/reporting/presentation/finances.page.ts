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
import type { Currency } from '@/shared/kernel/domain/currency';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { summarizeFinances } from '../domain/dashboard-summary';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';

const CURRENCIES: readonly Currency[] = ['EUR', 'USD', 'COP'];

/**
 * Dashboard · Finanzas (P04, legacy «Finanzas globales», L9369-9403): por viaje, personas efectivas,
 * estimación por persona y total del grupo (D-01), más el **gasto real** de Balance (TV1-035), que el
 * legacy no tenía. Selector de moneda de visualización como `dashFinanceCurrency`: los importes se
 * suman en EUR y se convierten con la tabla de referencia `legacy-2026-11` solo para mostrar. Forma
 * compacta de D-50 («290 €»), la del dashboard.
 */
@Component({
  selector: 'tr-finances-page',
  imports: [RouterLink, ZardButtonComponent, ZardEmptyComponent, LoadStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finances.page.html',
})
export class FinancesPage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly currencies = CURRENCIES;
  protected readonly currency = signal<Currency>('EUR');
  protected readonly summary = computed(() => summarizeFinances(this.store.trips()));

  ngOnInit(): void {
    void this.store.load();
  }

  /** Céntimos de euro → importe compacto en la moneda elegida (D-50). */
  protected money(eurCents: number): string {
    return formatAmount(convertMoney({ amountMinor: eurCents, currency: 'EUR' }, this.currency()), {
      compact: true,
    });
  }

  protected selectCurrency(value: string): void {
    if ((CURRENCIES as readonly string[]).includes(value)) this.currency.set(value as Currency);
  }
}
