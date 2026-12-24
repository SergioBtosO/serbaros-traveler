import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBedDouble,
  lucideBike,
  lucideBus,
  lucideCar,
  lucideCheck,
  lucideChevronDown,
  lucideFootprints,
  lucideHouse,
  lucideMoon,
  lucideSun,
  lucideUtensils,
  lucideInfo,
  lucidePlane,
  lucideRotateCcw,
  lucideShip,
  lucideTrainFront,
} from '@ng-icons/lucide';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { ZardInputComponent } from '@/shared/components/input';
import { CURRENCIES, CURRENCY_META, type Currency } from '@/shared/kernel/domain/currency';
import { convertMoney } from '@/shared/kernel/domain/exchange-rates';
import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { toDecimal, type Money } from '@/shared/kernel/domain/money';
import { DISPLAY_DECIMALS, formatAmount } from '@/shared/kernel/domain/money-format';
import type { BudgetHeadcount, GoalLevel, GoalProgress } from '../../domain/budget-goal';
import { BUDGET_TIERS, type BudgetTier } from '../../domain/plan-settings';
import type { Stop } from '../../domain/stop';
import { TRANSPORT_ICONS, TRANSPORT_LABELS } from '../transport-modes';
import { BudgetStore } from './budget.store';
import { RoutePickerComponent } from '../stops/route-picker.component';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/** Estilos (legacy `data-tier`, l. 2815): Mochilero, Estándar y Confort. */
const TIER_LABELS: Readonly<Record<BudgetTier, string>> = {
  budget: 'Mochilero',
  mid: 'Estándar',
  comfort: 'Confort',
};
const CURRENCY_LABELS: Readonly<Record<Currency, string>> = Object.fromEntries(
  CURRENCIES.map((c) => [c, `${c} (${CURRENCY_META[c].symbol})`]),
) as Readonly<Record<Currency, string>>;

/** Color de la barra de la meta: menta dentro de la meta, ámbar cerca y tono destructivo si la excede. */
const GOAL_BAR: Readonly<Record<GoalLevel, string>> = {
  within: 'bg-emerald-500',
  near: 'bg-amber-400',
  over: 'bg-destructive',
};

/** Colores del reparto Hospedaje · Comida · Transporte (puntos de la leyenda y barra). */
const SHARE_COLORS = {
  lodging: 'bg-violet-500',
  food: 'bg-amber-500',
  transport: 'bg-sky-500',
} as const;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
    /** «3.000,00 € · 65 % (+1.050,00 €)» o «600,00 € · 108 % (−50,00 €)». */
    line: `${formatAmount(goal.target)} · ${goal.percent} % (${over ? '−' : '+'}${gap})`,
    note: over ? `Excede tu meta estimada por ${gap}` : `Disponible dentro de tu meta: ${gap}`,
    bar: GOAL_BAR[goal.level],
    width: `${Math.min(100, goal.percent)}%`,
  };
}

/** «4 noches», o «2 noches pago · 2 noches casa» para title accesible y resumen sin N. */
export function nightsText(total: number, free: number): string {
  return free > 0
    ? `${plural(total - free, 'noche', 'noches')} pago · ${plural(free, 'noche', 'noches')} casa`
    : plural(total, 'noche', 'noches');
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
  imports: [
    NgIcon,
    RouterLink,
    RoutePickerComponent,
    ZardBadgeComponent,
    ZardButtonComponent,
    ZardCardComponent,
    ZardInputComponent,
  ],
  providers: [BudgetStore],
  viewProviders: [
    provideIcons({
      lucideBedDouble,
      lucideBike,
      lucideBus,
      lucideCar,
      lucideCheck,
      lucideChevronDown,
      lucideFootprints,
      lucideHouse,
      lucideMoon,
      lucideSun,
      lucideUtensils,
      lucideInfo,
      lucidePlane,
      lucideRotateCcw,
      lucideShip,
      lucideTrainFront,
    }),
  ],
  host: { '(document:click)': 'onDocumentClick($event)' },
  styleUrl: './budget.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './budget.page.html',
})
export class BudgetPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(BudgetStore);
  protected readonly tiers = BUDGET_TIERS.map((value) => ({ value, label: TIER_LABELS[value] }));
  protected readonly currencies = CURRENCIES.map((value) => ({
    value,
    label: CURRENCY_LABELS[value],
  }));
  protected readonly format = formatAmount;
  protected readonly groupLabel = groupLabel;
  protected readonly goalTexts = goalTexts;
  protected readonly nightsText = nightsText;
  protected readonly plural = plural;
  protected readonly shareColors = SHARE_COLORS;

  /** Paradas desplegadas en el desglose (maestro-detalle). */
  protected readonly expanded = signal<ReadonlySet<StopId>>(new Set());
  protected readonly allExpanded = computed(() => {
    const stops = this.store.stops();
    return stops.length > 0 && stops.every((s) => this.expanded().has(s.id));
  });
  protected readonly freeMenuOpen = signal(false);
  protected readonly editingGoal = signal(false);
  /** La tarjeta resumen está en pantalla; si no, en móvil y tableta se fija el total arriba. */
  protected readonly heroVisible = signal(true);
  private readonly hero = viewChild<ElementRef<HTMLElement>>('hero');
  private readonly freeMenu = viewChild<ElementRef<HTMLElement>>('freeMenu');
  private readonly goalInput = viewChild('goalInput', { read: ElementRef });
  private readonly km = new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: 0,
    useGrouping: 'always',
  } as Intl.NumberFormatOptions);

  protected readonly subtitle = computed(() => {
    const stops = this.store.stops();
    const nights = stops.reduce((total, s) => total + s.nights, 0);
    const counts = `${plural(stops.length, 'parada', 'paradas')} · ${plural(nights, 'noche', 'noches')}`;
    // Con varias rutas, el nombre ya está en el selector de debajo.
    return this.store.routes().length > 1 ? counts : `${this.store.routeName()} · ${counts}`;
  });

  /** Reparto del total por concepto, en porcentaje entero; `null` si el total es 0. */
  protected readonly shares = computed(() => {
    const estimate = this.store.budget()?.estimate;
    const total = estimate?.perPerson.amountMinor ?? 0;
    if (!estimate || total <= 0) return null;
    const parts = (
      [
        ['lodging', 'Hospedaje', estimate.lodging.amountMinor],
        ['food', 'Comida', estimate.food.amountMinor],
        ['transport', 'Transporte', estimate.transport.amountMinor],
      ] as const
    ).map(([key, name, value]) => ({
      key,
      name,
      value,
      color: SHARE_COLORS[key],
      percent: Math.round((value * 100) / total),
    }));
    return { parts, label: parts.map((p) => `${p.name} ${p.percent} %`).join(' · ') };
  });

  /** Valor inicial de «Editar meta»: la meta en la moneda del presupuesto, o vacío. */
  protected readonly goalValue = computed(() => {
    const goal = this.store.budget()?.goal;
    return goal ? String(toDecimal(goal.target)) : '';
  });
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
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => subscription.unsubscribe());

    // «Editar meta» lleva el foco al campo.
    effect(() => (this.goalInput()?.nativeElement as HTMLInputElement | undefined)?.select());

    // La tarjeta resumen se crea al cargar el plan: se observa cada vez que aparece.
    let observer: IntersectionObserver | null = null;
    destroyRef.onDestroy(() => observer?.disconnect());
    effect(() => {
      const hero = this.hero()?.nativeElement;
      observer?.disconnect();
      observer = null;
      if (!hero || typeof IntersectionObserver === 'undefined') return;
      observer = new IntersectionObserver(
        ([entry]) => this.heroVisible.set(entry.isIntersecting),
        // Solo cuenta como visible lo que queda por debajo de las barras fijas.
        { rootMargin: '-150px 0px 0px 0px' },
      );
      observer.observe(hero);
    });
  }

  protected toggle(id: StopId): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected toggleAll(): void {
    this.expanded.set(
      this.allExpanded() ? new Set() : new Set(this.store.stops().map((s) => s.id)),
    );
  }

  protected markAllFree(free: boolean): void {
    void this.store.setFreeStays(
      this.store.stops().filter((s) => s.nights > 0),
      free,
    );
  }

  protected closeFreeMenu(): void {
    this.freeMenuOpen.set(false);
    this.freeMenu()?.nativeElement.querySelector('button')?.focus();
  }

  protected onDocumentClick(event: Event): void {
    if (!this.freeMenuOpen()) return;
    const menu = this.freeMenu()?.nativeElement;
    if (menu && !menu.contains(event.target as Node)) this.freeMenuOpen.set(false);
  }

  protected async saveGoal(event: Event): Promise<void> {
    event.preventDefault();
    const raw = (event.target as HTMLFormElement).querySelector('input')?.value ?? '';
    if (await this.store.setGoal(raw)) this.editingGoal.set(false);
  }

  protected transportIcon(stop: Stop): string {
    return TRANSPORT_ICONS[stop.transportFromPrev];
  }

  /** Descripción del tramo sin los km entre paréntesis, que ya se muestran con separador de miles. */
  protected legDescription(description: string): string {
    return description.replace(/\s*\(\d+\s*km\)/, '');
  }

  /** Conceptos del tramo en filas separadas: «Automóvil: combustible + peaje» → [combustible, peaje]. */
  protected legParts(description: string): string[] {
    const text = this.legDescription(description).replace(/^[^:]*:\s*/, '');
    return text
      .split(/\s+\+\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
  }

  protected kmText(km: number): string {
    return `${this.km.format(km)} km`;
  }

  /** Tarifa corta para la fila resumen: en la moneda del presupuesto y sin decimales. */
  protected short(rate: Money): string {
    const currency = this.store.plan()?.budget.displayCurrency ?? 'EUR';
    return formatAmount(convertMoney(rate, currency), { compact: true });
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
