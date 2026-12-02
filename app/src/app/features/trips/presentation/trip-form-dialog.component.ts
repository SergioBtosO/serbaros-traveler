import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type ElementRef,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardSelectImports } from '@/shared/components/select/select.imports';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { isCurrency, type Currency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, zeroMoney } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { LightboxComponent, type LightboxImage } from '@/shared/ui/lightbox/lightbox.component';
import { ObjectUrls } from '@/shared/ui/lightbox/object-urls';
import { CreateTrip } from '../application/create-trip.use-case';
import { GetTripQuery } from '../application/get-trip.query';
import { GetTripCoverQuery, SetTripCover } from '../application/set-trip-cover.use-case';
import { TripRepository } from '../application/trip-repository';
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

/** Portada elegida en el formulario: se mantiene, se pone una nueva (ya comprimida) o se quita. */
type CoverDraft =
  | { readonly kind: 'keep' }
  | { readonly kind: 'set'; readonly blob: Blob }
  | { readonly kind: 'remove' };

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
      `Has cambiado la moneda base. La meta de ${formatAmount(conversion.from)} queda en 0 ` +
      `${definition.baseCurrency} al convertirla, así que se ha quitado. ${recalculated}`
    );
  }
  return (
    `Has cambiado la moneda base. La meta pasa de ${formatAmount(conversion.from)} a ` +
    `${formatAmount(conversion.to)} con la tabla de tasas ${conversion.ratesVersion}. Si vuelves a ` +
    `cambiar de moneda, el redondeo puede mover algún céntimo. ${recalculated}`
  );
}

/**
 * Modal M02 «Define tu viaje» / «Editar tu viaje» (legacy l. 4094-4290 y 8243-8527). Va en el outlet
 * `modal` del shell, así que el dashboard sigue debajo y la URL se puede compartir.
 * Solo recoge datos: las reglas las valida el dominio y el error llega traducido.
 * Portada (RN-07, TV1-034): se comprime al elegirla, se ve como `blob:` y se guarda al enviar con
 * `SetTripCover`, que se compone aquí. `GetTripCoverQuery` llega de `trips.providers.ts`.
 * Pendiente: integrantes del borrador (AddMember), fuera de TV1-021.
 */
@Component({
  selector: 'tr-trip-form-dialog',
  imports: [
    ...ZardDialogImports,
    ...ZardSelectImports,
    ZardButtonComponent,
    ZardInputComponent,
    LightboxComponent,
  ],
  providers: [
    ObjectUrls,
    {
      provide: SetTripCover,
      useFactory: () =>
        new SetTripCover(
          inject(TripRepository),
          inject(FileStorage),
          inject(ImageCompressor),
          inject(IdGenerator),
          inject(Clock),
          inject(TransactionRunner),
        ),
    },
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
  private readonly setTripCover = inject(SetTripCover);
  private readonly getTripCover = inject(GetTripCoverQuery);
  private readonly objectUrls = inject(ObjectUrls);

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

  /** URL `blob:` de la portada que se ve (la guardada o la recién elegida). */
  protected readonly coverUrl = signal<string | null>(null);
  protected readonly coverBusy = signal(false);
  protected readonly coverError = signal<string | null>(null);
  protected readonly coverViewerOpen = signal(false);
  /** `alt` con el título, para que el lector de pantalla diga de qué viaje es (QA). */
  protected readonly coverAlt = computed(() => {
    const title = this.form().title.trim();
    return title ? `Portada del viaje ${title}` : 'Portada del viaje';
  });
  protected readonly coverImages = computed<readonly LightboxImage[]>(() => {
    const url = this.coverUrl();
    return url ? [{ url, alt: this.coverAlt() }] : [];
  });
  private readonly coverFile = viewChild<ElementRef<HTMLInputElement>>('coverFile');
  private coverDraft: CoverDraft = { kind: 'keep' };
  /** Adónde ir al cerrar: al espacio del viaje recién creado o solo cerrar el modal. */
  private nextPage: readonly string[] | undefined;

  protected readonly isEdit = computed(() => this.tripId() !== undefined);
  protected readonly heading = computed(() =>
    this.isEdit() ? 'Editar tu viaje' : 'Define tu viaje',
  );
  protected readonly submitLabel = computed(() =>
    this.isEdit() ? 'Guardar cambios' : 'Iniciar viaje',
  );
  protected readonly budgetPreviewFormatted = computed(() => {
    const currency = this.form().budgetCurrency;
    const amount = Number(this.form().budgetAmount.replace(',', '.'));
    const parsed = Number.isFinite(amount)
      ? moneyFromDecimal(amount, currency)
      : { ok: false as const };
    return formatAmount(parsed.ok ? parsed.value : zeroMoney(currency));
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
      const cover = await this.getTripCover.execute(trip);
      if (cover && this.coverDraft.kind === 'keep') this.showCover(cover);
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

  /** Con `aria-disabled` el input sigue activo: no se abre el selector mientras se trabaja. */
  protected guardCoverPicker(event: Event): void {
    if (this.coverBusy() || this.busy()) event.preventDefault();
  }

  protected async onCoverSelected(event: Event): Promise<void> {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.[0];
    if (!input || !file || this.coverBusy()) return;
    this.coverError.set(null);
    this.coverBusy.set(true);
    try {
      const prepared = await this.setTripCover.prepare(file);
      if (!prepared.ok) {
        this.coverError.set(prepared.error.message);
        return;
      }
      this.coverDraft = { kind: 'set', blob: prepared.value };
      this.showCover(prepared.value);
    } finally {
      // Se vacía para que volver a elegir el mismo archivo dispare `change` otra vez.
      input.value = '';
      this.coverBusy.set(false);
    }
  }

  protected removeCover(): void {
    this.coverDraft = { kind: 'remove' };
    this.coverError.set(null);
    this.showCover(null);
    // El botón desaparece al pulsarlo: el foco pasa al selector de archivo y no se pierde (QA).
    this.coverFile()?.nativeElement.focus();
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
        const coverSaved = await this.saveCover(
          result.value.trip,
          'Los cambios se han guardado, pero no la portada. ',
        );
        if (!coverSaved) return;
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
        // Si la portada falla, el viaje ya existe: el siguiente envío lo edita en vez de crear otro.
        this.editing.set(result.value);
        const coverSaved = await this.saveCover(
          result.value,
          'El viaje se ha creado, pero no su portada. ',
        );
        if (!coverSaved) return;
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

  /**
   * Guarda la portada elegida, si cambió. Devuelve `false` si falla: el error se ve en el formulario,
   * que sigue abierto con el viaje ya guardado para poder reintentar.
   */
  private async saveCover(trip: Trip, prefix = ''): Promise<boolean> {
    const draft = this.coverDraft;
    if (draft.kind === 'keep') return true;
    if (draft.kind === 'remove' && !trip.definition.cover) return true;
    const result = await this.setTripCover.execute({
      tripId: trip.id,
      expectedVersion: trip.meta.version,
      cover: draft.kind === 'set' ? draft.blob : null,
    });
    if (!result.ok) {
      this.coverError.set(prefix + result.error.message);
      return false;
    }
    this.coverDraft = { kind: 'keep' };
    this.editing.set(result.value);
    return true;
  }

  /** Cambia la imagen que se ve y revoca la URL `blob:` anterior. */
  private showCover(blob: Blob | null): void {
    this.objectUrls.revoke(this.coverUrl());
    this.coverUrl.set(blob ? this.objectUrls.create(blob) : null);
  }

  private fail(error: DomainError): void {
    this.error.set(tripErrorMessage(error));
  }
}
