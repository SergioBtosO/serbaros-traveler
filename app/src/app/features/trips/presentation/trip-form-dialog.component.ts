import { ACCOUNT_TRIP_UNREADABLE, AccountTrips } from '@/shared/kernel/application/account-trips';
import {
  afterNextRender,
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
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowLeft,
  lucideArrowRight,
  lucideCheck,
  lucideImagePlus,
  lucideTrash2,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardSelectImports } from '@/shared/components/select/select.imports';
import { Clock } from '@/shared/kernel/application/clock';
import { currencyInputStep, isCurrency } from '@/shared/kernel/domain/currency';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { DateRangePickerComponent } from '@/shared/ui/date-range-picker/date-range-picker.component';
import { LightboxComponent, type LightboxImage } from '@/shared/ui/lightbox/lightbox.component';
import { ObjectUrls } from '@/shared/ui/lightbox/object-urls';
import { CreateTrip, type TripPlace } from '../application/create-trip.use-case';
import { GetTripQuery } from '../application/get-trip.query';
import { GetTripCoverQuery, SetTripCover } from '../application/set-trip-cover.use-case';
import { UpdateTripDefinition } from '../application/update-trip-definition.use-case';
import type { BudgetGoalScope, TripDefinition } from '../domain/trip-definition';
import type { GoalConversion, Trip } from '../domain/trip';
import {
  CURRENCY_OPTIONS,
  DEFAULT_COVERS,
  emptyTripForm,
  stepMembers,
  toDefinitionInput,
  tripFormFrom,
  validateTripForm,
  type DefaultCoverId,
  type DefaultCoverOption,
  type TripFormField,
  type TripFormValue,
} from './trip-form';
import { tripErrorMessage } from './trip-messages';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/** Portada elegida en el formulario: se mantiene, se usa una predefinida o se sube una propia. */
type CoverDraft =
  | { readonly kind: 'keep' }
  | { readonly kind: 'preset'; readonly preset: DefaultCoverOption }
  | { readonly kind: 'set'; readonly blob: Blob };

const STEP1_FIELDS: readonly TripFormField[] = [
  'title',
  'startDate',
  'endDate',
  'membersMin',
  'membersMax',
];

const ALL_FIELDS: readonly TripFormField[] = [...STEP1_FIELDS, 'budgetAmount', 'cover'];

/** Cierra el outlet del modal y, si se indica, navega a otra página a la vez. */
const closeModal = (primary?: readonly string[]) =>
  primary ? { outlets: { primary: [...primary], modal: null } } : { outlets: { modal: null } };

/** Texto del aviso de moneda base (D-25), con la conversión de la meta (D-33) si la hubo. */
function currencyNotice(definition: TripDefinition, conversion: GoalConversion | null): string {
  const recalculated = `El presupuesto y los importes del viaje se recalculan en ${definition.baseCurrency}.`;
  const goal = definition.budgetGoal;
  if (!conversion) {
    const kept = goal
      ? goal.amount.currency === definition.baseCurrency
        ? ` La meta queda en ${formatAmount(goal.amount)}.`
        : ` La meta sigue en ${goal.amount.currency}, la moneda que elegiste para ella.`
      : '';
    return `Has cambiado la moneda base. ${recalculated}${kept}`;
  }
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
 * Modal M02 «Define tu viaje» / «Editar tu viaje».
 * En móvil (< 600px) funciona como wizard de 2 pasos; en tablet/escritorio (>= 600px) muestra
 * una vista única asimétrica 60/40. Todos los campos son obligatorios y preselecciona una portada
 * WebP local por defecto para evitar fricción de abandono.
 */
@Component({
  selector: 'tr-trip-form-dialog',
  imports: [
    ...ZardDialogImports,
    ...ZardSelectImports,
    ZardButtonComponent,
    ZardInputComponent,
    LightboxComponent,
    DateRangePickerComponent,
    NgIcon,
  ],
  providers: [ObjectUrls],
  viewProviders: [
    provideIcons({
      lucideAlertCircle,
      lucideArrowLeft,
      lucideArrowRight,
      lucideCheck,
      lucideImagePlus,
      lucideTrash2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-form-dialog.component.html',
})
export class TripFormDialogComponent implements OnInit {
  /** `:tripId` de la ruta `editar-viaje/:tripId`; sin él, el modal crea un viaje. */
  readonly tripId = input<string | undefined>(undefined);

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly createTrip = inject(CreateTrip);
  private readonly updateDefinition = inject(UpdateTripDefinition);
  private readonly getTrip = inject(GetTripQuery);
  private readonly permissions = inject(TripPermissions);
  private readonly setTripCover = inject(SetTripCover);
  private readonly getTripCover = inject(GetTripCoverQuery);
  private readonly objectUrls = inject(ObjectUrls);

  private readonly clock = inject(Clock);
  private readonly accounts = inject(AccountTrips, { optional: true });
  /** Al crear con la sesión abierta se elige dónde. Por defecto, en la cuenta. Sin conexión, aquí. */
  protected readonly canChoosePlace =
    (this.accounts?.signedIn() && !this.accounts.copying()) ?? false;
  protected readonly place = signal<TripPlace>(this.canChoosePlace ? 'account' : 'device');
  protected readonly places: readonly { value: TripPlace; label: string; hint: string }[] = [
    { value: 'account', label: 'En mi cuenta', hint: 'Lo verás donde entres. Necesita conexión.' },
    { value: 'device', label: 'Solo en este dispositivo', hint: 'Funciona también sin conexión.' },
  ];
  /** El viaje vive, o va a vivir, en la cuenta. */
  protected readonly inAccount = computed(() => {
    const id = this.tripId();
    return id === undefined ? this.place() === 'account' : (this.accounts?.has(id) ?? false);
  });
  protected readonly currencies = CURRENCY_OPTIONS;
  protected readonly currencyInputStep = currencyInputStep;
  protected readonly defaultCovers = DEFAULT_COVERS;
  protected readonly scopes: readonly { value: BudgetGoalScope; label: string }[] = [
    { value: 'person', label: 'Por persona' },
    { value: 'group', label: 'Por grupo' },
  ];
  protected readonly memberFields = [
    { target: 'min', id: 'trip-members-min', field: 'membersMin' as const, label: 'Mínimo' },
    { target: 'max', id: 'trip-members-max', field: 'membersMax' as const, label: 'Máximo' },
  ] as const;

  protected readonly visible = signal(true);
  protected readonly mobileStep = signal<1 | 2>(1);
  protected readonly form = signal<TripFormValue>(emptyTripForm(this.clock.today()));
  protected readonly touched = signal<ReadonlySet<TripFormField>>(new Set());
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly currencyNotice = signal<string | null>(null);
  private readonly editing = signal<Trip | null>(null);
  private budgetAmountEdited = false;

  /** Portada por defecto activa (`playa` preseleccionada al abrir para crear). */
  protected readonly selectedPreset = signal<DefaultCoverId | null>(DEFAULT_COVERS[0]!.id);
  private lastPreset: DefaultCoverOption = DEFAULT_COVERS[0]!;
  private readonly customCoverUrl = signal<string | null>(null);
  protected readonly isDraggingCover = signal(false);
  protected readonly coverBusy = signal(false);
  protected readonly coverError = signal<string | null>(null);
  protected readonly coverViewerOpen = signal(false);

  protected readonly coverUrl = computed(() => {
    const custom = this.customCoverUrl();
    if (custom) return custom;
    const presetId = this.selectedPreset();
    return presetId ? (DEFAULT_COVERS.find((c) => c.id === presetId)?.url ?? null) : null;
  });

  protected readonly hasCustomCover = computed(() => this.customCoverUrl() !== null);
  protected readonly hasCover = computed(() => this.coverUrl() !== null);
  /** Se está editando y la portada se queda como esté: `unread` si aún no se ha podido abrir. */
  protected readonly keptCover = signal<'none' | 'unread' | null>(null);
  protected readonly keptCoverText = computed(() => {
    if (this.hasCover() || this.loadingCover()) return null;
    if (this.keptCover() === 'unread') {
      return 'La portada no se ha podido abrir ahora. Si no eliges otra, se queda la que hay.';
    }
    return this.keptCover() ? 'Este viaje no tiene portada. Puedes elegir una.' : null;
  });
  private readonly loadingCover = signal(false);

  protected readonly coverAlt = computed(() => {
    const title = this.form().title.trim();
    return title ? `Portada del viaje ${title}` : 'Portada del viaje';
  });

  protected readonly coverImages = computed<readonly LightboxImage[]>(() => {
    const url = this.coverUrl();
    return url ? [{ url, alt: this.coverAlt() }] : [];
  });

  protected readonly fieldErrors = computed(() =>
    validateTripForm(this.form(), this.keptCover() !== null || this.hasCover()),
  );

  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  private readonly dateRangePicker = viewChild(DateRangePickerComponent);
  private readonly budgetInput = viewChild<ElementRef<HTMLInputElement>>('budgetInput');
  private readonly coverFile = viewChild<ElementRef<HTMLInputElement>>('coverFile');
  private readonly coverDropzone = viewChild<ElementRef<HTMLElement>>('coverDropzone');

  private coverDraft: CoverDraft = { kind: 'preset', preset: DEFAULT_COVERS[0]! };
  private nextPage: readonly string[] | undefined;

  protected readonly isEdit = computed(() => this.tripId() !== undefined);
  protected readonly datesOnly = this.route.snapshot.url?.[0]?.path === 'definir-fechas';
  protected readonly heading = computed(() =>
    this.datesOnly ? 'Definir fechas' : this.isEdit() ? 'Editar tu viaje' : 'Define tu viaje',
  );
  protected readonly submitLabel = computed(() =>
    this.datesOnly ? 'Guardar fechas' : this.isEdit() ? 'Guardar cambios' : 'Iniciar viaje',
  );

  constructor() {
    afterNextRender(() => {
      if (!this.isEdit()) {
        setTimeout(() => this.titleInput()?.nativeElement?.focus());
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const id = this.tripId();
    if (id === undefined) return;
    try {
      const trip = await this.getTrip.execute(id as TripId);
      if (!trip) {
        this.loadError.set(tripErrorMessage({ code: 'TRIP_NOT_FOUND', message: '' }));
        return;
      }
      // El modal también se abre por su dirección, sin pasar por ningún botón.
      if (!this.permissions.canIn(id, 'trip.define')) {
        this.loadError.set('Solo quien administra el viaje puede cambiar su definición.');
        return;
      }
      this.editing.set(trip);
      this.budgetAmountEdited = false;
      const initialForm = tripFormFrom(trip.definition);
      if (this.datesOnly && initialForm.datesPending) {
        const defaults = emptyTripForm(this.clock.today());
        this.form.set({
          ...initialForm,
          datesPending: false,
          startDate: initialForm.startDate || defaults.startDate,
          endDate: initialForm.endDate || defaults.endDate,
        });
      } else {
        this.form.set(initialForm);
      }
      await this.keepCover(trip);
    } catch {
      this.loadError.set(
        this.inAccount()
          ? ACCOUNT_TRIP_UNREADABLE
          : tripErrorMessage({ code: 'TRIPS_UNAVAILABLE', message: '' }),
      );
    }
  }

  /**
   * La portada guardada no se toca mientras se lee, ni si no se puede leer: la predeterminada la sustituiría
   * al guardar. En el dispositivo, si ya no está su archivo, se ofrece la predeterminada como siempre.
   */
  private async keepCover(trip: Trip): Promise<void> {
    const stored = trip.definition.cover !== null;
    if (!stored && !this.inAccount()) return;
    const draft: CoverDraft = { kind: 'keep' };
    this.coverDraft = draft;
    this.selectedPreset.set(null);
    this.keptCover.set(stored ? 'unread' : 'none');
    if (!stored) return;
    this.loadingCover.set(true);
    const cover = await this.getTripCover.execute(trip);
    this.loadingCover.set(false);
    if (this.coverDraft !== draft) return;
    if (cover) this.showCustomCover(cover);
    else if (!this.inAccount()) {
      this.keptCover.set(null);
      this.selectedPreset.set(this.lastPreset.id);
      this.coverDraft = { kind: 'preset', preset: this.lastPreset };
    }
  }

  protected patch(change: Partial<TripFormValue>): void {
    this.form.update((value) => ({ ...value, ...change }));
  }

  protected toggleDatesPending(): void {
    const current = this.form();
    const nextPending = !current.datesPending;
    if (!nextPending && (!current.startDate || !current.endDate)) {
      const defaults = emptyTripForm(this.clock.today());
      this.patch({
        datesPending: false,
        startDate: current.startDate || defaults.startDate,
        endDate: current.endDate || defaults.endDate,
      });
      return;
    }
    this.patch({ datesPending: nextPending });
  }

  protected touch(field: TripFormField): void {
    this.touched.update((set) => {
      if (set.has(field)) return set;
      const next = new Set(set);
      next.add(field);
      return next;
    });
  }

  protected visibleError(field: TripFormField): string | null {
    return this.touched().has(field) ? (this.fieldErrors()[field] ?? null) : null;
  }

  protected isFieldValid(field: TripFormField): boolean {
    return !this.fieldErrors()[field];
  }

  protected fieldBorderClass(field: TripFormField): string {
    if (this.visibleError(field)) {
      return 'border-red-400/75 focus-visible:border-red-400 focus-visible:ring-red-400/25';
    }
    if (this.isFieldValid(field)) {
      return 'border-[#10D9B5]/55 focus-visible:border-[#10D9B5] focus-visible:ring-[#10D9B5]/25';
    }
    return 'border-border';
  }

  protected dateRangeBorderClass(): string {
    if (this.visibleError('startDate') || this.visibleError('endDate')) {
      return 'border-red-400/75 focus-visible:border-red-400 focus-visible:ring-red-400/25';
    }
    if (this.isFieldValid('startDate') && this.isFieldValid('endDate')) {
      return 'border-[#10D9B5]/55 focus-visible:border-[#10D9B5] focus-visible:ring-[#10D9B5]/25';
    }
    return 'border-border';
  }

  protected step(target: 'min' | 'max', delta: number): void {
    this.touch(target === 'min' ? 'membersMin' : 'membersMax');
    this.patch(stepMembers(this.form(), target, delta));
  }

  protected setMembers(target: 'min' | 'max', value: number): void {
    if (!Number.isFinite(value)) return;
    this.patch(target === 'min' ? { membersMin: value } : { membersMax: value });
  }

  protected setBudgetAmount(value: string): void {
    this.budgetAmountEdited = true;
    this.patch({ budgetAmount: value, budgetCurrency: this.form().baseCurrency });
  }

  protected setBaseCurrency(value: string | string[]): void {
    if (typeof value !== 'string' || !isCurrency(value)) return;
    const keepsGoal = Boolean(this.editing()?.definition.budgetGoal) && !this.budgetAmountEdited;
    this.patch(
      keepsGoal ? { baseCurrency: value } : { baseCurrency: value, budgetCurrency: value },
    );
  }

  protected nextStep(): void {
    this.markTouched(STEP1_FIELDS);
    const errors = this.fieldErrors();
    const firstInvalid = STEP1_FIELDS.find((f) => Boolean(errors[f]));
    if (firstInvalid) {
      this.focusField(firstInvalid);
      return;
    }
    this.mobileStep.set(2);
    setTimeout(() => this.budgetInput()?.nativeElement.focus());
  }

  protected prevStep(): void {
    this.mobileStep.set(1);
    setTimeout(() => this.titleInput()?.nativeElement.focus());
  }

  protected selectPresetCover(preset: DefaultCoverOption): void {
    if (this.coverBusy() || this.busy()) return;
    this.coverError.set(null);
    this.showCustomCover(null);
    this.lastPreset = preset;
    this.selectedPreset.set(preset.id);
    this.coverDraft = { kind: 'preset', preset };
  }

  protected triggerCoverPicker(): void {
    if (this.coverBusy() || this.busy()) return;
    this.coverFile()?.nativeElement.click();
  }

  protected guardCoverPicker(event: Event): void {
    if (this.coverBusy() || this.busy()) event.preventDefault();
  }

  protected onCoverDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.coverBusy() && !this.busy()) {
      this.isDraggingCover.set(true);
    }
  }

  protected onCoverDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDraggingCover.set(false);
  }

  protected async onCoverDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDraggingCover.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) await this.processCoverFile(file);
  }

  protected async onCoverSelected(event: Event): Promise<void> {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.[0];
    if (!input || !file) return;
    try {
      await this.processCoverFile(file);
    } finally {
      input.value = '';
    }
  }

  protected removeCustomCover(): void {
    this.coverError.set(null);
    this.showCustomCover(null);
    this.selectedPreset.set(this.lastPreset.id);
    this.coverDraft = { kind: 'preset', preset: this.lastPreset };
    this.coverDropzone()?.nativeElement.focus();
  }

  protected onFormKeydown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void this.submit(event);
    }
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.coverBusy()) return;
    this.error.set(null);
    this.markTouched(ALL_FIELDS);

    const errors = this.fieldErrors();
    const firstInvalid = ALL_FIELDS.find((f) => Boolean(errors[f]));
    if (firstInvalid) {
      if (STEP1_FIELDS.includes(firstInvalid)) {
        this.mobileStep.set(1);
      }
      this.focusField(firstInvalid);
      return;
    }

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
          this.budgetAmountEdited = false;
          this.form.set(tripFormFrom(result.value.trip.definition));
          this.currencyNotice.set(
            currencyNotice(result.value.trip.definition, result.value.goalConversion),
          );
        } else this.close();
      } else {
        const result = await this.createTrip.execute(input.value, this.place());
        if (!result.ok) return this.fail(result.error);
        this.nextPage = ['viajes', result.value.id];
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

  private async processCoverFile(file: File): Promise<void> {
    if (this.coverBusy() || this.busy()) return;
    this.coverError.set(null);
    this.coverBusy.set(true);
    try {
      const prepared = await this.setTripCover.prepare(file);
      if (!prepared.ok) {
        this.coverError.set(prepared.error.message);
        return;
      }
      this.selectedPreset.set(null);
      this.coverDraft = { kind: 'set', blob: prepared.value };
      this.showCustomCover(prepared.value);
    } finally {
      this.coverBusy.set(false);
    }
  }

  private async saveCover(trip: Trip, prefix = ''): Promise<boolean> {
    const draft = this.coverDraft;
    if (draft.kind === 'keep') return true;

    let blobToSave: Blob;
    if (draft.kind === 'preset') {
      try {
        const response = await fetch(draft.preset.url);
        if (!response.ok) throw new Error('preset fetch failed');
        const rawBlob = await response.blob();
        const prepared = await this.setTripCover.prepare(rawBlob);
        if (!prepared.ok) {
          this.coverError.set(prefix + prepared.error.message);
          return false;
        }
        blobToSave = prepared.value;
      } catch {
        this.coverError.set(prefix + 'No se pudo preparar la portada seleccionada.');
        return false;
      }
    } else {
      blobToSave = draft.blob;
    }

    const result = await this.setTripCover.execute({
      tripId: trip.id,
      expectedVersion: trip.meta.version,
      cover: blobToSave,
    });
    if (!result.ok) {
      this.coverError.set(prefix + result.error.message);
      return false;
    }
    this.coverDraft = { kind: 'keep' };
    this.editing.set(result.value);
    return true;
  }

  private showCustomCover(blob: Blob | null): void {
    this.objectUrls.revoke(this.customCoverUrl());
    this.customCoverUrl.set(blob ? this.objectUrls.create(blob) : null);
  }

  private markTouched(fields: readonly TripFormField[]): void {
    this.touched.update((set) => {
      const next = new Set(set);
      for (const f of fields) next.add(f);
      return next;
    });
  }

  private focusField(field: TripFormField): void {
    if (field === 'startDate' || field === 'endDate') {
      this.dateRangePicker()?.focus(field === 'startDate' ? 'start' : 'end');
      return;
    }
    const el =
      field === 'title'
        ? this.titleInput()?.nativeElement
        : field === 'budgetAmount'
          ? this.budgetInput()?.nativeElement
          : field === 'cover'
            ? this.coverDropzone()?.nativeElement
            : null;
    setTimeout(() => el?.focus());
  }

  private fail(error: DomainError): void {
    this.error.set(tripErrorMessage(error));
  }
}
