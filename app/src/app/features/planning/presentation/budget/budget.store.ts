import { ACCOUNT_TRIP_UNREADABLE, AccountTrips } from '@/shared/kernel/application/account-trips';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import type { Currency } from '@/shared/kernel/domain/currency';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import {
  budgetOf,
  GetBudgetContextQuery,
  ResetCustomRates,
  SetBudgetGoal,
  SetBudgetSettings,
  SetCustomRate,
  SetFreeStays,
} from '../../application/budget.use-cases';
import { PlanEditor, type PlanChange } from '../../application/plan-editor';
import type { TripBudgetContext } from '../../application/plan-trip-reader';
import { SelectEditingRoute } from '../../application/route.use-cases';
import { TravelRateCatalog } from '../../application/travel-rate-catalog';
import { GetTripPlanQuery } from '../../application/trip-plan.use-cases';
import type { BudgetTier } from '../../domain/plan-settings';
import { isFreeStay, type CustomRates, type Stop } from '../../domain/stop';
import { editingRoute, type TripPlan } from '../../domain/trip-plan';
import { planErrorMessage } from '../planning-messages';

/**
 * Estado de la subpestaña Presupuesto (TV1-030, P13): el presupuesto estimado por persona de la ruta
 * en edición, el estilo, la moneda, las tarifas personalizadas y, con los datos del viaje, el total
 * del grupo y la meta. Solo invoca casos de uso.
 */
@Injectable()
export class BudgetStore {
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly getContext = inject(GetBudgetContextQuery);
  private readonly catalog = inject(TravelRateCatalog);
  private readonly setSettings = inject(SetBudgetSettings);
  private readonly setCustomRate = inject(SetCustomRate);
  private readonly resetRates = inject(ResetCustomRates);
  private readonly setFreeStaysCommand = inject(SetFreeStays);
  private readonly setGoalCommand = inject(SetBudgetGoal);
  private readonly selectEditingRoute = inject(SelectEditingRoute, { optional: true });

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly pendingWrites = signal(0);

  readonly plan = signal<TripPlan | null>(null);
  /** Personas efectivas y meta del viaje; `null` si no se pudieron leer. */
  readonly context = signal<TripBudgetContext | null>(null);
  readonly loading = signal(true);
  readonly saving = computed(() => this.pendingWrites() > 0);
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);

  constructor() {
    const editor = inject(PlanEditor, { optional: true });
    const destroyRef = inject(DestroyRef, { optional: true });
    if (editor) {
      const off = editor.subscribe((plan) => {
        if (this.tripId === plan.tripId && plan.meta.version >= (this.plan()?.meta.version ?? 0)) {
          this.plan.set(plan);
        }
      });
      destroyRef?.onDestroy(off);
    }
  }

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
  /** Paradas con alguna tarifa personalizada (incluido «Casa 0 €»): lo que «Restablecer» deshace. */
  readonly customCount = computed(
    () => this.stops().filter((s) => Object.keys(s.customRates).length > 0).length,
  );
  readonly hasCustomRates = computed(() => this.customCount() > 0);
  /** Paradas con hospedaje gratuito («🏠 Casa 0 €»). */
  readonly freeCount = computed(() => this.stops().filter(isFreeStay).length);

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
        this.error.set(
          this.accounts?.has(tripId)
            ? ACCOUNT_TRIP_UNREADABLE
            : planErrorMessage(domainError('PLAN_UNAVAILABLE', '')),
        );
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

  /** «🏠 Casa 0 €» de una parada: lo activa o, si ya lo tiene, vuelve a la tarifa orientativa. */
  toggleFreeStay(stop: Stop): Promise<void> {
    return this.setFreeStays([stop], !isFreeStay(stop));
  }

  /** Marca o desmarca «🏠 Casa 0 €» en varias paradas de una vez (selector en bloque). */
  setFreeStays(stops: readonly Stop[], free: boolean): Promise<void> {
    if (stops.length === 0) return Promise.resolve();
    const who = stops.length === 1 ? stops[0].place.name : `${stops.length} paradas`;
    return this.run(
      (tripId) =>
        this.setFreeStaysCommand.execute({ tripId, stopIds: stops.map((s) => s.id), free }),
      free ? `${who}: hospedaje gratuito` : `${who}: vuelve a la tarifa orientativa`,
    );
  }

  /**
   * «Editar meta»: fija el importe de la meta en la moneda del presupuesto; vacío o 0 la quita. Luego
   * vuelve a leer el contexto para que la barra se actualice.
   */
  async setGoal(raw: string): Promise<boolean> {
    const tripId = this.tripId;
    if (!tripId) return false;
    const currency = this.plan()?.budget.displayCurrency ?? 'EUR';
    const text = raw.trim().replace(',', '.');
    const amount = text ? Number(text) : 0;
    const money = moneyFromDecimal(amount, currency);
    if (!Number.isFinite(amount) || amount < 0 || !money.ok) {
      this.error.set('Escribe un importe válido, 0 o más.');
      return false;
    }
    const result = await this.setGoalCommand.execute({
      tripId,
      amount: amount > 0 ? money.value : null,
    });
    if (!result.ok) {
      this.error.set(planErrorMessage(result.error));
      return false;
    }
    this.error.set(null);
    await this.refreshContext();
    this.announcement.set(amount > 0 ? 'Meta actualizada' : 'Meta quitada');
    return true;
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
    this.pendingWrites.update((n) => n + 1);
    const next = this.queue
      .then(async () => {
        const tripId = this.tripId;
        if (!tripId) return;
        const result = await command(tripId);
        if (this.tripId !== tripId) return;
        if (!result.ok) {
          this.error.set(planErrorMessage(result.error));
          return;
        }
        this.error.set(null);
        if (result.value.plan.meta.version >= (this.plan()?.meta.version ?? 0)) {
          this.plan.set(result.value.plan);
        }
        this.announcement.set(message);
      })
      .finally(() => this.pendingWrites.update((n) => Math.max(0, n - 1)));
    this.queue = next.catch(() => undefined);
    return next;
  }
}
