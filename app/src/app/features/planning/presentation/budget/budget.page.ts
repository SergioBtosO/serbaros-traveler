import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { CURRENCIES, type Currency } from '@/shared/kernel/domain/currency';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import type { TripId } from '@/shared/kernel/domain/ids';
import { toDecimal, type Money } from '@/shared/kernel/domain/money';
import { DISPLAY_DECIMALS, formatMoney } from '@/shared/kernel/domain/money-format';
import { BUDGET_TIERS, type BudgetTier } from '../../domain/plan-settings';
import type { Stop } from '../../domain/stop';
import { TRANSPORT_LABELS } from '../transport-modes';
import { BudgetStore } from './budget.store';

/** Estilos (legacy `data-tier`, l. 2815): Mochilero, Estándar y Confort. */
const TIER_LABELS: Readonly<Record<BudgetTier, string>> = {
  budget: 'Mochilero',
  mid: 'Estándar',
  comfort: 'Confort',
};
const CURRENCY_LABELS: Readonly<Record<Currency, string>> = {
  EUR: 'EUR (€)',
  USD: 'USD ($)',
  COP: 'COP ($)',
};

/** `:tripId` de la ruta o de sus antecesoras (`viajes/:tripId/planificador/presupuesto`). */
function tripIdFrom(route: ActivatedRoute) {
  return route.paramMap.pipe(
    map(
      () => route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean) ?? null,
    ),
  );
}

/**
 * Presupuesto estimado del Planificador (TV1-030, P13, legacy `#panel-budget`, l. 2811): por persona,
 * de la ruta en edición, con estilo, moneda, resumen por concepto y desglose editable por parada y
 * tramo. La meta de presupuesto y el total del grupo llegan en el segundo PR de TV1-030.
 */
@Component({
  selector: 'tr-budget-page',
  imports: [ZardButtonComponent, ZardInputComponent],
  providers: [BudgetStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './budget.page.html',
})
export class BudgetPage {
  protected readonly store = inject(BudgetStore);
  protected readonly tiers = BUDGET_TIERS.map((value) => ({ value, label: TIER_LABELS[value] }));
  protected readonly currencies = CURRENCIES.map((value) => ({
    value,
    label: CURRENCY_LABELS[value],
  }));
  protected readonly format = formatMoney;
  private readonly tripId = toSignal(tripIdFrom(inject(ActivatedRoute)), { initialValue: null });

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
  }

  protected transport(stop: Stop): string {
    return TRANSPORT_LABELS[stop.transportFromPrev];
  }

  /** Importe de una tarifa en la moneda del presupuesto, como número para el campo. */
  protected shownDecimal(rate: Money): string {
    const currency = this.store.plan()?.budget.displayCurrency ?? 'EUR';
    return String(toDecimal(convertMoney(rate, currency)));
  }

  /** Valor del campo: la tarifa personalizada, convertida si se escribió en otra moneda; vacío si no. */
  protected inputValue(rate: Money, custom: boolean): string {
    return custom ? this.shownDecimal(rate) : '';
  }

  protected step(): string {
    const currency = this.store.plan()?.budget.displayCurrency ?? 'EUR';
    return DISPLAY_DECIMALS[currency] ? '0.01' : '1';
  }
}
