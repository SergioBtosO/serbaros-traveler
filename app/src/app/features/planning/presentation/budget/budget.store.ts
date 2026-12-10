import { computed, inject, Injectable, signal } from '@angular/core';
import type { Currency } from '@/shared/kernel/domain/currency';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import {
  budgetOf,
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetSettings,
  SetCustomRate,
} from '../../application/budget.use-cases';
import type { PlanChange } from '../../application/plan-editor';
import type { TripBudgetContext } from '../../application/plan-trip-reader';
import { SelectEditingRoute } from '../../application/route.use-cases';
import { TravelRateCatalog } from '../../application/travel-rate-catalog';
import { GetTripPlanQuery } from '../../application/trip-plan.use-cases';
import type { BudgetTier } from '../../domain/plan-settings';
import type { CustomRates, Stop } from '../../domain/stop';
import { editingRoute, type TripPlan } from '../../domain/trip-plan';
import { planErrorMessage } from '../planning-messages';

/**
 * Estado de la subpestaña Presupuesto (TV1-030, P13): el presupuesto estimado por persona de la ruta
 * en edición, el estilo, la moneda, las tarifas personalizadas y, con los datos del viaje, el total
 * del grupo y la meta. Solo invoca casos de uso.
 */
@Injectable()
export class BudgetStore {
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly getContext = inject(GetBudgetContextQuery);
  private readonly catalog = inject(TravelRateCatalog);
  private readonly setSettings = inject(SetBudgetSettings);
  private readonly setCustomRate = inject(SetCustomRate);
  private readonly resetRates = inject(ResetCustomRates);
  private readonly selectEditingRoute = inject(SelectEditingRoute, { optional: true });

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  readonly plan = signal<TripPlan | null>(null);
  /** Personas efectivas y meta del viaje; `null` si no se pudieron leer. */
  readonly context = signal<TripBudgetContext | null>(null);
  readonly loading = signal(true);
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

  readonly budget = computed(() => {
    const plan = this.plan();
    return plan ? budgetOf(plan, this.catalog, this.context()) : null;
  });
  readonly stops = computed<readonly Stop[]>(() => {
    const plan = this.plan();
    return plan ? editingRoute(plan).stops : [];
  });
  readonly routeName = computed(() => {
    const plan = this.plan();
    return plan ? editingRoute(plan).name : '';
  });
  readonly routes = computed(() => {
    const plan = this.plan();
    if (!plan) return [];
    return plan.routes.map((r) => ({
      id: r.id,
      name: r.name,
      editing: r.id === plan.editingRouteId,
      agenda: r.id === plan.agendaRouteId,
    }));
  });
  readonly hasCustomRates = computed(() =>
    this.stops().some((s) => Object.keys(s.customRates).length > 0),
  );

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.loading.set(true);
    try {
      const [plan, context] = await Promise.all([
        this.getPlan.execute(tripId),
        this.getContext.execute(tripId),
      ]);
      if (this.tripId === tripId) {
        this.plan.set(plan);
        this.context.set(context);
      }
    } catch {
      if (this.tripId === tripId)
        this.error.set(planErrorMessage(domainError('PLAN_UNAVAILABLE', '')));
    } finally {
      if (this.tripId === tripId) this.loading.set(false);
    }
  }

  /** Vuelve a leer la meta y las personas (al cerrar «Editar viaje» o cambiar integrantes). */
  async refreshContext(): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    try {
      const context = await this.getContext.execute(tripId);
      if (this.tripId === tripId) this.context.set(context);
    } catch {
      // Se conserva el último contexto leído: el estimado por persona no depende de él.
    }
  }

  /**
   * El otro campo (la moneda) se lee dentro de la cola, cuando las órdenes anteriores ya dejaron su
   * plan: así una moneda y un estilo pulsados seguidos no se pisan (M2).
   */
  setTier(tier: BudgetTier, label: string): Promise<void> {
    return this.run(
      (tripId) =>
        this.setSettings.execute({
          tripId,
          tier,
          displayCurrency: this.plan()?.budget.displayCurrency ?? 'EUR',
        }),
      `Estilo: ${label}`,
    );
  }

  setCurrency(displayCurrency: Currency): Promise<void> {
    return this.run(
      (tripId) =>
        this.setSettings.execute({
          tripId,
          tier: this.plan()?.budget.tier ?? 'mid',
          displayCurrency,
        }),
      `Presupuesto en ${displayCurrency}`,
    );
  }

  selectRoute(routeId: RouteId): Promise<void> {
    if (!this.selectEditingRoute) return Promise.resolve();
    const name = this.routes().find((r) => r.id === routeId)?.name ?? '';
    return this.run(
      (tripId) => this.selectEditingRoute!.execute({ tripId, routeId }),
      name ? `Presupuesto de «${name}»` : 'Ruta cambiada',
    );
  }

  /**
   * Fija una tarifa personalizada con lo escrito, en la moneda del presupuesto (D-13); vacío la quita
   * y vuelve a la tarifa de las tablas. La moneda se fija al escribir, fuera de la cola: es la que
   * la persona veía junto al campo, aunque haya un cambio de moneda pendiente (el importe guarda su
   * moneda y se convierte al mostrarse).
   */
  setRate(stop: Stop, kind: keyof CustomRates, raw: string): Promise<void> {
    const currency = this.plan()?.budget.displayCurrency ?? 'EUR';
    const text = raw.trim().replace(',', '.');
    if (!text) {
      return this.run(
        (tripId) => this.setCustomRate.execute({ tripId, stopId: stop.id, kind, rate: null }),
        `${stop.place.name}: vuelve a la tarifa orientativa`,
      );
    }
    const amount = Number(text);
    const rate = moneyFromDecimal(amount, currency);
    if (!Number.isFinite(amount) || amount < 0 || !rate.ok) {
      this.error.set('Escribe un importe válido, 0 o más.');
      return Promise.resolve();
    }
    return this.run(
      (tripId) =>
        this.setCustomRate.execute({ tripId, stopId: stop.id as StopId, kind, rate: rate.value }),
      `${stop.place.name}: tarifa personalizada guardada`,
    );
  }

  resetCustomRates(): Promise<void> {
    return this.run(
      (tripId) => this.resetRates.execute({ tripId }),
      'Tarifas orientativas restablecidas',
    );
  }

  private run(
    command: (tripId: TripId) => Promise<Result<PlanChange<null>, DomainError>>,
    message: string,
  ): Promise<void> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return;
      const result = await command(tripId);
      if (this.tripId !== tripId) return;
      if (!result.ok) {
        this.error.set(planErrorMessage(result.error));
        return;
      }
      this.error.set(null);
      this.plan.set(result.value.plan);
      this.announcement.set(message);
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}
