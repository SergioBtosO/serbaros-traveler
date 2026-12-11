import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { CURRENCIES, type Currency } from '@/shared/kernel/domain/currency';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import type { TripId } from '@/shared/kernel/domain/ids';
import { toDecimal, type Money } from '@/shared/kernel/domain/money';
import { DISPLAY_DECIMALS, formatAmount } from '@/shared/kernel/domain/money-format';
import type { BudgetHeadcount, GoalLevel, GoalProgress } from '../../domain/budget-goal';
import { BUDGET_TIERS, type BudgetTier } from '../../domain/plan-settings';
import type { Stop } from '../../domain/stop';
import { TRANSPORT_LABELS } from '../transport-modes';
import { BudgetStore } from './budget.store';
import { RoutePickerComponent } from '../stops/route-picker.component';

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

/** Color de la barra de la meta (legacy l. 8370-8375). */
const GOAL_BAR: Readonly<Record<GoalLevel, string>> = {
  within: 'bg-cyan-500',
  near: 'bg-amber-400',
  over: 'bg-rose-500',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «Total grupo (3 confirmados)», «(3 viajeros)» o «(mín. 2 pers.)», como el legacy (l. 8412-8415). */
export function groupLabel(headcount: BudgetHeadcount): string {
  const who =
    headcount.basis === 'confirmed'
      ? plural(headcount.count, 'confirmado', 'confirmados')
      : headcount.basis === 'registered'
        ? plural(headcount.count, 'viajero', 'viajeros')
        : `mín. ${headcount.count} pers.`;
  return `Total grupo (${who})`;
}

/** Textos de la meta (legacy l. 8362-8381), con las personas de HeadcountPolicy (D-01). */
export function goalTexts(goal: GoalProgress) {
  const over = goal.remaining.amountMinor < 0;
  const gap = formatAmount({
    ...goal.remaining,
    amountMinor: Math.abs(goal.remaining.amountMinor),
  });
  return {
    label: goal.scope === 'group' ? `Meta del grupo (${goal.headcount} pers.)` : 'Meta por persona',
    values: `${formatAmount(goal.actual)} / ${formatAmount(goal.target)} (${goal.percent} %)`,
    note: over ? `Excede tu meta estimada por ${gap}` : `Disponible dentro de tu meta: ${gap}`,
    bar: GOAL_BAR[goal.level],
    width: `${Math.min(100, goal.percent)}%`,
  };
}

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
 * tramo; con los datos del viaje, el total del grupo y la meta (legacy `budget-group-summary-box` y
 * `trip-budget-target-box`), con las personas efectivas de HeadcountPolicy (D-01).
 */
@Component({
  selector: 'tr-budget-page',
  imports: [RouterLink, RoutePickerComponent, ZardButtonComponent, ZardInputComponent],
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
  protected readonly format = formatAmount;
  protected readonly groupLabel = groupLabel;
  protected readonly goalTexts = goalTexts;
  protected readonly tripId = toSignal(tripIdFrom(inject(ActivatedRoute)), { initialValue: null });

  constructor() {
    effect(() => {
      const id = this.tripId();
      // `untracked`: el effect solo depende del viaje, no de las señales que lea `open()` (M1).
      if (id) untracked(() => void this.store.open(id as TripId));
    });
    // Al cerrar «Editar viaje» (outlet `modal`), la meta o las personas pueden haber cambiado.
    const subscription = inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => void this.store.refreshContext());
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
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
