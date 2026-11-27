import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardSelectImports } from '@/shared/components/select/select.imports';
import { Clock } from '@/shared/kernel/application/clock';
import { isCurrency, type Currency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatMoney } from '@/shared/kernel/domain/money-format';
import { CreateTrip } from '../application/create-trip.use-case';
import { GetTripQuery } from '../application/get-trip.query';
import { UpdateTripDefinition } from '../application/update-trip-definition.use-case';
import type { BudgetGoalScope, TripDefinition } from '../domain/trip-definition';
import type { GoalConversion, Trip } from '../domain/trip';
import {
  CURRENCY_LABELS,
  CURRENCY_OPTIONS,
  emptyTripForm,
  stepMembers,
  toDefinitionInput,
  tripFormFrom,
  type TripFormValue,
} from './trip-form';
import { tripErrorMessage } from './trip-messages';

/** Cierra el outlet del modal y, si se indica, navega a otra página a la vez. */
const closeModal = (primary?: readonly string[]) =>
  primary ? { outlets: { primary: [...primary], modal: null } } : { outlets: { modal: null } };

/** Texto del aviso de moneda base (D-25), con la conversión de la meta (D-33) si la hubo. */
function currencyNotice(definition: TripDefinition, conversion: GoalConversion | null): string {
  const recalculated = `El presupuesto y los importes del viaje se recalculan en ${definition.baseCurrency}.`;
  const goal = definition.budgetGoal;
  if (!conversion) {
    const kept = goal
      ? ` La meta sigue en ${goal.amount.currency}, la moneda que elegiste para ella.`
      : '';
    return `Has cambiado la moneda base. ${recalculated}${kept}`;
  }
  // 4b (second review de S04): si la meta convertida se redondea a 0, el dominio la quita.
  if (!goal) {
    return (
      `Has cambiado la moneda base. La meta de ${formatMoney(conversion.from)} queda en 0 ` +
      `${definition.baseCurrency} al convertirla, así que se ha quitado. ${recalculated}`
    );
  }
  return (
    `Has cambiado la moneda base. La meta pasa de ${formatMoney(conversion.from)} a ` +
    `${formatMoney(conversion.to)} con la tabla de tasas ${conversion.ratesVersion}. Si vuelves a ` +
    `cambiar de moneda, el redondeo puede mover algún céntimo. ${recalculated}`
  );
}

/**
 * Modal M02 «Define tu viaje» / «Editar tu viaje» (legacy l. 4094-4290 y 8243-8527). Va en el outlet
 * `modal` del shell, así que el dashboard sigue debajo y la URL se puede compartir.
 * Solo recoge datos: las reglas las valida el dominio y el error llega traducido.
 * Pendiente: portada (FileStorage, ADR-017) e integrantes del borrador (AddMember), fuera de TV1-021.
 */
@Component({
  selector: 'tr-trip-form-dialog',
  imports: [
    CurrencyPipe,
    ...ZardDialogImports,
    ...ZardSelectImports,
    ZardButtonComponent,
    ZardInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-form-dialog.component.html',
})
export class TripFormDialogComponent implements OnInit {
  /** `:tripId` de la ruta `editar-viaje/:tripId`; sin él, el modal crea un viaje. */
  readonly tripId = input<string | undefined>(undefined);

  private readonly router = inject(Router);
  private readonly createTrip = inject(CreateTrip);
  private readonly updateDefinition = inject(UpdateTripDefinition);
  private readonly getTrip = inject(GetTripQuery);

  protected readonly currencies = CURRENCY_OPTIONS;
  protected readonly currencyLabels = CURRENCY_LABELS;
  protected readonly scopes: readonly { value: BudgetGoalScope; label: string }[] = [
    { value: 'person', label: 'Por persona' },
    { value: 'group', label: 'Por grupo' },
  ];
  protected readonly memberFields = [
    { target: 'min', id: 'trip-members-min', label: 'Mínimo' },
    { target: 'max', id: 'trip-members-max', label: 'Máximo' },
  ] as const;

  protected readonly visible = signal(true);
  protected readonly form = signal<TripFormValue>(emptyTripForm(inject(Clock).today()));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** Aviso tras cambiar la moneda base (D-25), con la meta convertida si la hay (D-33). */
  protected readonly currencyNotice = signal<string | null>(null);
  private readonly editing = signal<Trip | null>(null);
  /** Adónde ir al cerrar: al espacio del viaje recién creado o solo cerrar el modal. */
  private nextPage: readonly string[] | undefined;

  protected readonly isEdit = computed(() => this.tripId() !== undefined);
  protected readonly heading = computed(() =>
    this.isEdit() ? 'Editar tu viaje' : 'Define tu viaje',
  );
  protected readonly submitLabel = computed(() =>
    this.isEdit() ? 'Guardar cambios' : 'Iniciar viaje',
  );
  protected readonly budgetPreview = computed(() => {
    const amount = Number(this.form().budgetAmount.replace(',', '.'));
    return Number.isFinite(amount) ? amount : 0;
  });

  async ngOnInit(): Promise<void> {
    const id = this.tripId();
    if (id === undefined) return;
    try {
      const trip = await this.getTrip.execute(id as TripId);
      if (!trip) {
        this.loadError.set(tripErrorMessage({ code: 'TRIP_NOT_FOUND', message: '' }));
        return;
      }
      this.editing.set(trip);
      this.form.set(tripFormFrom(trip.definition));
    } catch {
      this.loadError.set(tripErrorMessage({ code: 'TRIPS_UNAVAILABLE', message: '' }));
    }
  }

  protected patch(change: Partial<TripFormValue>): void {
    this.form.update((value) => ({ ...value, ...change }));
  }

  protected step(target: 'min' | 'max', delta: number): void {
    this.patch(stepMembers(this.form(), target, delta));
  }

  protected setMembers(target: 'min' | 'max', value: number): void {
    if (!Number.isFinite(value)) return;
    this.patch(target === 'min' ? { membersMin: value } : { membersMax: value });
  }

  /**
   * Como el legacy, la moneda de la meta sigue a la base mientras se crea el viaje o si aún no tiene
   * meta. Si ya la tiene, se queda en la moneda guardada y el dominio la convierte al guardar (D-33):
   * reetiquetar el importe sin convertirlo cambiaría la meta.
   */
  protected setBaseCurrency(value: string | string[]): void {
    if (typeof value !== 'string' || !isCurrency(value)) return;
    const keepsGoal = Boolean(this.editing()?.definition.budgetGoal);
    this.patch(
      keepsGoal ? { baseCurrency: value } : { baseCurrency: value, budgetCurrency: value },
    );
  }

  protected setBudgetCurrency(value: string | string[]): void {
    if (typeof value === 'string' && isCurrency(value))
      this.patch({ budgetCurrency: value as Currency });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.error.set(null);
    const current = this.editing();
    const input = toDefinitionInput(this.form(), { cover: current?.definition.cover ?? null });
    if (!input.ok) return this.fail(input.error);

    this.busy.set(true);
    try {
      if (current) {
        const result = await this.updateDefinition.execute({
          tripId: current.id,
          expectedVersion: current.meta.version,
          definition: input.value,
        });
        if (!result.ok) return this.fail(result.error);
        this.editing.set(result.value.trip);
        if (result.value.baseCurrencyChanged) {
          this.form.set(tripFormFrom(result.value.trip.definition));
          this.currencyNotice.set(
            currencyNotice(result.value.trip.definition, result.value.goalConversion),
          );
        } else this.close();
      } else {
        const result = await this.createTrip.execute(input.value);
        if (!result.ok) return this.fail(result.error);
        // Como el legacy (setAppView('workspace')): el viaje nuevo se abre en su Planificador.
        this.nextPage = ['viajes', result.value.id];
        this.close();
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected close(): void {
    this.visible.set(false);
  }

  protected onVisibleChange(open: boolean): void {
    if (!open) this.close();
  }

  protected afterClose(): void {
    void this.router.navigate([closeModal(this.nextPage)]);
  }

  private fail(error: DomainError): void {
    this.error.set(tripErrorMessage(error));
  }
}
