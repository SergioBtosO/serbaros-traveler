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
import { CreateTrip } from '../application/create-trip.use-case';
import { GetTripQuery } from '../application/get-trip.query';
import { UpdateTripDefinition } from '../application/update-trip-definition.use-case';
import type { BudgetGoalScope } from '../domain/trip-definition';
import type { Trip } from '../domain/trip';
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
  template: `
    <z-dialog
      [zVisible]="visible()"
      (zVisibleChange)="onVisibleChange($event)"
      (zAfterClose)="afterClose()"
      zWidth="min(48rem, calc(100vw - 2rem))"
    >
      <z-dialog-header>
        <z-dialog-title [zTitle]="heading()" />
        <z-dialog-description
          zDescription="Cuéntanos lo esencial para comenzar a organizar tu aventura."
        />
      </z-dialog-header>

      @if (loadError(); as message) {
        <p role="alert" class="text-destructive text-sm">{{ message }}</p>
      } @else {
        <form
          id="trip-form"
          class="grid max-h-[65vh] gap-5 overflow-y-auto px-1 md:grid-cols-2"
          novalidate
          (submit)="submit($event)"
        >
          <div class="flex flex-col gap-4">
            <div class="flex flex-col gap-1.5">
              <label for="trip-title" class="text-sm font-medium">Título del viaje</label>
              <input
                z-input
                id="trip-title"
                name="title"
                type="text"
                required
                placeholder="Ej. Japón"
                [value]="form().title"
                (input)="patch({ title: $any($event.target).value })"
              />
            </div>

            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-medium">Fechas estimadas</legend>
              <div class="grid grid-cols-2 gap-2">
                <div class="flex flex-col gap-1">
                  <label for="trip-start-date" class="text-muted-foreground text-xs"
                    >Fecha de inicio</label
                  >
                  <input
                    z-input
                    id="trip-start-date"
                    name="startDate"
                    type="date"
                    [value]="form().startDate"
                    (input)="patch({ startDate: $any($event.target).value })"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="trip-end-date" class="text-muted-foreground text-xs"
                    >Fecha de regreso</label
                  >
                  <input
                    z-input
                    id="trip-end-date"
                    name="endDate"
                    type="date"
                    [value]="form().endDate"
                    (input)="patch({ endDate: $any($event.target).value })"
                  />
                </div>
              </div>
              <p class="text-muted-foreground text-xs">
                Déjalas vacías si aún no las sabes: el viaje queda con «Fechas por definir».
              </p>
            </fieldset>

            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-medium">Número de integrantes</legend>
              <div class="grid grid-cols-2 gap-2">
                @for (field of memberFields; track field.target) {
                  <div class="flex flex-col gap-1">
                    <label [for]="field.id" class="text-muted-foreground text-xs">{{
                      field.label
                    }}</label>
                    <div class="flex items-center gap-1">
                      <button
                        z-button
                        zType="outline"
                        zSize="icon-sm"
                        type="button"
                        [attr.aria-label]="'Restar 1 al ' + field.label.toLowerCase()"
                        (click)="step(field.target, -1)"
                      >
                        −
                      </button>
                      <input
                        z-input
                        type="number"
                        min="1"
                        max="99"
                        class="text-center"
                        [id]="field.id"
                        [value]="field.target === 'min' ? form().membersMin : form().membersMax"
                        (input)="setMembers(field.target, $any($event.target).valueAsNumber)"
                      />
                      <button
                        z-button
                        zType="outline"
                        zSize="icon-sm"
                        type="button"
                        [attr.aria-label]="'Sumar 1 al ' + field.label.toLowerCase()"
                        (click)="step(field.target, 1)"
                      >
                        +
                      </button>
                    </div>
                  </div>
                }
              </div>
            </fieldset>

            <div class="flex flex-col gap-1.5">
              <span id="trip-base-currency-label" class="text-sm font-medium">Moneda base</span>
              <z-select
                zLabel="Moneda base"
                data-testid="trip-base-currency"
                [zValue]="form().baseCurrency"
                (zValueChange)="setBaseCurrency($event)"
              >
                @for (code of currencies; track code) {
                  <z-select-item [zValue]="code">{{ currencyLabels[code] }}</z-select-item>
                }
              </z-select>
              <p class="text-muted-foreground text-xs">
                Puedes cambiarla cuando quieras: te avisaremos de que los importes se recalculan.
              </p>
            </div>
          </div>

          <div class="flex flex-col gap-4">
            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-medium">
                Presupuesto estimado
                <span class="text-muted-foreground font-normal">(opcional)</span>
              </legend>
              <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Alcance">
                @for (scope of scopes; track scope.value) {
                  <button
                    z-button
                    type="button"
                    role="radio"
                    [zType]="form().budgetScope === scope.value ? 'default' : 'outline'"
                    [attr.aria-checked]="form().budgetScope === scope.value"
                    (click)="patch({ budgetScope: scope.value })"
                  >
                    {{ scope.label }}
                  </button>
                }
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div class="flex flex-col gap-1">
                  <label for="trip-budget-amount" class="text-muted-foreground text-xs"
                    >Importe</label
                  >
                  <input
                    z-input
                    id="trip-budget-amount"
                    name="budgetAmount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="3000.00"
                    [value]="form().budgetAmount"
                    (input)="patch({ budgetAmount: $any($event.target).value })"
                  />
                  <span class="text-muted-foreground text-xs" data-testid="trip-budget-formatted">{{
                    budgetPreview() | currency: form().budgetCurrency : 'symbol' : '1.2-2'
                  }}</span>
                </div>
                <div class="flex flex-col gap-1">
                  <span class="text-muted-foreground text-xs">Moneda</span>
                  <z-select
                    zLabel="Moneda del presupuesto"
                    [zValue]="form().budgetCurrency"
                    (zValueChange)="setBudgetCurrency($event)"
                  >
                    @for (code of currencies; track code) {
                      <z-select-item [zValue]="code">{{ code }}</z-select-item>
                    }
                  </z-select>
                </div>
              </div>
            </fieldset>
          </div>
        </form>

        @if (error(); as message) {
          <p role="alert" class="text-destructive text-sm" data-testid="trip-form-error">
            {{ message }}
          </p>
        }
        @if (currencyNotice()) {
          <p
            role="status"
            class="bg-muted rounded-md p-3 text-sm"
            data-testid="trip-currency-notice"
          >
            Has cambiado la moneda base. El presupuesto y los importes del viaje se recalculan en
            {{ form().baseCurrency }}; la meta conserva su moneda.
          </p>
        }
      }

      <z-dialog-footer>
        @if (currencyNotice()) {
          <button z-button type="button" (click)="close()">Entendido</button>
        } @else {
          <button z-button zType="outline" type="button" (click)="close()">Cancelar</button>
          @if (!loadError()) {
            <button z-button type="submit" form="trip-form" [disabled]="busy()">
              {{ submitLabel() }}
            </button>
          }
        }
      </z-dialog-footer>
    </z-dialog>
  `,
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
  protected readonly currencyNotice = signal(false);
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

  /** Como el legacy: al cambiar la moneda base, la del presupuesto la sigue. */
  protected setBaseCurrency(value: string | string[]): void {
    if (typeof value === 'string' && isCurrency(value)) {
      this.patch({ baseCurrency: value, budgetCurrency: value });
    }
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
        if (result.value.baseCurrencyChanged) this.currencyNotice.set(true);
        else this.close();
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
