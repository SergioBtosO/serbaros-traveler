import type { MemberPersonalData } from '../../application/get-member-personal-data.query';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideArrowLeft,
  lucideArrowRight,
  lucideChevronDown,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import {
  CityComboboxComponent,
  IDLE_CITY_SEARCH,
  type CitySearchResult,
  type CitySearchState,
} from '@/shared/ui/city-combobox/city-combobox.component';
import type { MemberId, OriginId, StopId } from '@/shared/kernel/domain/ids';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { TRANSPORT_MODES, type TransportMode } from '@/shared/kernel/domain/transport-mode';
import {
  EMPTY_ITINERARY,
  LIVES_AT_DESTINATION,
  MEMBER_ROLES,
  PERSONAL_FIELDS,
  type MemberItinerary,
  type Residence,
  type AttendanceStatus,
  type Member,
  type MemberRole,
  type PersonalData,
  type PersonalField,
} from '../../domain/member';
import {
  FIELD_INPUTS,
  FIELD_LABELS,
  FIELD_PLACEHOLDERS,
  ROLE_LABELS,
  STATUS_LABELS,
} from './member-labels';
import { MembersStore } from './members.store';

interface MemberFormValue {
  name: string;
  role: MemberRole;
  status: AttendanceStatus;
  personalData: Record<PersonalField, string>;
  livesIn: Residence;
  itinerary: MemberItinerary;
}

/** Nombre de cada medio (legacy `TRANSPORT_MODES`). */
const MODE_LABELS: Readonly<Record<TransportMode, string>> = {
  plane: 'Avión',
  train: 'Tren',
  bus: 'Bus',
  car: 'Automóvil',
  moto: 'Moto',
  walk: 'Caminando',
  ship: 'Barco',
};

const emptyData = (): Record<PersonalField, string> =>
  Object.fromEntries(PERSONAL_FIELDS.map((f) => [f, ''])) as Record<PersonalField, string>;

/**
 * Alta y edición de un integrante con divulgación progresiva: vista simple por defecto (90% de los
 * casos) y vista personalizada para ida, vuelta o ruta parcial, usando el combobox de ciudades.
 */
@Component({
  selector: 'tr-member-form-dialog',
  imports: [
    ...ZardDialogImports,
    ZardButtonComponent,
    ZardInputComponent,
    CityComboboxComponent,
    NgIcon,
  ],
  viewProviders: [
    provideIcons({ lucideAlertCircle, lucideArrowLeft, lucideArrowRight, lucideChevronDown }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './member-form-dialog.component.html',
})
export class MemberFormDialogComponent {
  protected readonly store = inject(MembersStore);
  readonly visible = model(false);
  /** Integrante a editar; `null` para añadir uno nuevo. */
  readonly member = model<Member | null>(null);

  protected readonly fields = PERSONAL_FIELDS;
  protected readonly labels = FIELD_LABELS;
  protected readonly placeholders = FIELD_PLACEHOLDERS;
  protected readonly inputs = FIELD_INPUTS;
  protected readonly roles = MEMBER_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }));
  protected readonly statuses = (['confirmed', 'pending'] as const).map((value) => ({
    value,
    label: STATUS_LABELS[value],
  }));
  protected readonly destinationValue = LIVES_AT_DESTINATION;
  protected readonly modes = TRANSPORT_MODES.map((value) => ({ value, label: MODE_LABELS[value] }));
  protected readonly destination = computed(() => this.store.stops()[0]?.name ?? '');
  protected readonly last = computed(() => this.store.stops().at(-1)?.name ?? '');
  protected readonly originPills = computed(() =>
    this.form().livesIn ? [] : this.store.suggestedOrigins(),
  );

  protected readonly form = signal<MemberFormValue>({
    name: '',
    role: 'traveler',
    status: 'confirmed',
    personalData: emptyData(),
    livesIn: null,
    itinerary: EMPTY_ITINERARY,
  });
  protected readonly customRoute = signal(false);
  protected readonly mobileStep = signal<1 | 2>(1);
  protected readonly touched = signal<ReadonlySet<string>>(new Set());
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** `ready` permite escribirlos y guardarlos. En los demás casos no se envían. */
  protected readonly personal = signal<'ready' | 'loading' | 'hidden' | 'failed'>('ready');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  private readonly editable = computed(() => (this.personal() === 'ready' ? this.fields : []));
  protected readonly requiredFields = computed(() =>
    this.editable().filter((f) => this.required(f)),
  );
  protected readonly optionalFields = computed(() =>
    this.editable().filter((f) => !this.required(f)),
  );
  protected readonly filledOptionalCount = computed(
    () => this.optionalFields().filter((f) => Boolean(this.form().personalData[f]?.trim())).length,
  );
  protected readonly hasInitialLogistics = computed(() =>
    Boolean(this.member()?.livesIn || this.customRoute()),
  );
  protected readonly heading = computed(() =>
    this.member() ? `Editar a ${this.member()!.name}` : 'Añadir integrante',
  );
  /** Un integrante de baja no cambia de estado desde aquí: se reactiva desde su tarjeta (D-32). */
  protected readonly inactive = computed(() => this.member()?.status === 'inactive');

  // Combobox states for Vive en, Sale desde, and Regresa a
  protected readonly livesInQuery = signal('');
  protected readonly livesInSearch = signal<CitySearchState>(IDLE_CITY_SEARCH);
  protected readonly departFromQuery = signal('');
  protected readonly departFromSearch = signal<CitySearchState>(IDLE_CITY_SEARCH);
  protected readonly returnToQuery = signal('');
  protected readonly returnToSearch = signal<CitySearchState>(IDLE_CITY_SEARCH);

  protected readonly livesInCityName = computed(() => {
    const livesIn = this.form().livesIn;
    if (livesIn === LIVES_AT_DESTINATION) return this.destination() || 'El destino';
    if (!livesIn) return '';
    return this.store.origins().find((o) => o.id === livesIn)?.name ?? '';
  });

  protected readonly joinStopName = computed(() => {
    const id = this.form().itinerary.joinStopId;
    if (!id) return this.destination();
    return this.store.stops().find((s) => s.id === id)?.name ?? this.destination();
  });

  protected readonly leaveStopName = computed(() => {
    const id = this.form().itinerary.leaveStopId;
    if (!id) return this.last();
    return this.store.stops().find((s) => s.id === id)?.name ?? this.last();
  });

  protected readonly departCityName = computed(
    () => this.departFromQuery().trim() || this.livesInCityName(),
  );

  protected readonly returnCityName = computed(
    () => this.form().itinerary.returnTo.trim() || this.livesInCityName(),
  );

  /** Regla lógica única: mostrar Llega en solo si Sale desde != Se une en. */
  protected readonly needsArrivalTransport = computed(() => {
    const from = this.departCityName();
    const to = this.joinStopName();
    if (!from) return false;
    if (!to) return this.form().livesIn !== LIVES_AT_DESTINATION;
    return normalizeForComparison(from) !== normalizeForComparison(to);
  });

  /** Regla lógica única: mostrar Regresa en solo si Deja la ruta en != Regresa a. */
  protected readonly needsDepartureTransport = computed(() => {
    const from = this.leaveStopName();
    const to = this.returnCityName();
    if (!to) return false;
    if (!from) return this.form().livesIn !== LIVES_AT_DESTINATION;
    return normalizeForComparison(from) !== normalizeForComparison(to);
  });

  protected readonly autoSummary = computed(() => {
    const lives = this.livesInCityName();
    const from = this.departCityName() || lives || 'su origen';
    const to = this.returnCityName() || lives || 'su origen';
    const partial =
      this.form().itinerary.joinStopId || this.form().itinerary.leaveStopId
        ? 'ruta parcial'
        : 'ruta completa';
    return `Sale de ${from} · ${partial} · vuelve a ${to}`;
  });

  constructor() {
    // Al abrir, el formulario parte del integrante o vacío. Solo depende de abrir y de qué integrante:
    // crear un origen desde «Vive en» cambia el viaje y no debe reiniciar lo que se está editando.
    effect(() => {
      if (!this.visible()) return;
      const memberId = this.member()?.id ?? null;
      untracked(() => this.resetForm(memberId));
    });
  }

  private resetForm(memberId: string | null): void {
    const member = memberId ? this.member() : null;
    this.error.set(null);
    this.mobileStep.set(1);
    this.touched.set(new Set());
    const itinerary = member?.itinerary ?? EMPTY_ITINERARY;
    const livesIn = member?.livesIn ?? null;
    const hasCustom = Boolean(
      itinerary.joinStopId ||
      itinerary.leaveStopId ||
      itinerary.returnTo.trim() ||
      (itinerary.arrivalMode &&
        itinerary.departureMode &&
        itinerary.arrivalMode !== itinerary.departureMode),
    );
    this.customRoute.set(hasCustom);
    this.form.set({
      name: member?.name ?? '',
      role: member?.role ?? 'traveler',
      status: member && member.status !== 'inactive' ? member.status : 'confirmed',
      personalData: {
        ...emptyData(),
        ...(member?.personalData as Record<PersonalField, string>),
      },
      livesIn,
      itinerary,
    });
    const originName =
      livesIn === LIVES_AT_DESTINATION
        ? this.destination()
        : (this.store.origins().find((o) => o.id === livesIn)?.name ?? '');
    this.livesInQuery.set(originName);
    this.departFromQuery.set('');
    this.returnToQuery.set(itinerary.returnTo);
    this.livesInSearch.set(IDLE_CITY_SEARCH);
    this.departFromSearch.set(IDLE_CITY_SEARCH);
    this.returnToSearch.set(IDLE_CITY_SEARCH);
    this.personal.set('ready');
    if (member && this.store.inAccount()) void this.loadPersonalData(member.id);
    this.clearUnneededModes();
    if (!member) {
      setTimeout(() => this.nameInput()?.nativeElement?.focus());
    }
  }

  protected retryPersonalData(): void {
    const member = this.member();
    if (member) void this.loadPersonalData(member.id);
  }

  /** La cuenta los entrega aparte. Hasta tenerlos no se puede guardar: un campo vacío los borraría. */
  private async loadPersonalData(memberId: MemberId): Promise<void> {
    this.personal.set('loading');
    let read: MemberPersonalData;
    try {
      read = await this.store.readPersonalData(memberId);
    } catch {
      read = { kind: 'failed' };
    }
    if (!this.visible() || this.member()?.id !== memberId) return;
    if (read.kind === 'read') {
      const personalData = { ...emptyData(), ...(read.data as Record<PersonalField, string>) };
      this.form.update((form) => ({ ...form, personalData }));
    }
    this.personal.set(read.kind === 'read' ? 'ready' : read.kind);
  }

  protected touch(key: string): void {
    this.touched.update((set) => {
      if (set.has(key)) return set;
      const next = new Set(set);
      next.add(key);
      return next;
    });
  }

  protected fieldError(key: 'name' | PersonalField): string | null {
    if (!this.touched().has(key)) return null;
    if (key === 'name') {
      return this.form().name.trim() ? null : 'Escribe el nombre del integrante.';
    }
    if (this.required(key) && !this.form().personalData[key]?.trim()) {
      return `${this.labels[key]} es obligatorio.`;
    }
    return null;
  }

  protected fieldBorderClass(key: 'name' | PersonalField): string {
    if (this.fieldError(key)) {
      return 'border-red-400/75 focus-visible:border-red-400 focus-visible:ring-red-400/25';
    }
    const filled =
      key === 'name'
        ? Boolean(this.form().name.trim())
        : Boolean(this.form().personalData[key]?.trim());
    if (filled) {
      return 'border-[#10D9B5]/55 focus-visible:border-[#10D9B5] focus-visible:ring-[#10D9B5]/25';
    }
    return 'border-border';
  }

  protected nextStep(): void {
    this.touch('name');
    for (const field of this.requiredFields()) {
      this.touch(field);
    }
    if (this.fieldError('name')) {
      setTimeout(() => this.nameInput()?.nativeElement?.focus());
      return;
    }
    for (const field of this.requiredFields()) {
      if (this.fieldError(field)) return;
    }
    this.mobileStep.set(2);
  }

  protected prevStep(): void {
    this.mobileStep.set(1);
    setTimeout(() => this.nameInput()?.nativeElement?.focus());
  }

  protected onFormKeydown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void this.submit(event);
    }
  }

  protected required(field: PersonalField): boolean {
    return this.store.fieldsConfig()?.[field] === 'required';
  }

  protected patch(change: Partial<MemberFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected patchData(field: PersonalField, value: string): void {
    this.form.update((form) => ({
      ...form,
      personalData: { ...form.personalData, [field]: value },
    }));
  }

  protected setLivesInDestination(): void {
    this.patch({ livesIn: LIVES_AT_DESTINATION });
    this.livesInQuery.set(this.destination() || 'El destino');
    this.livesInSearch.set(IDLE_CITY_SEARCH);
    this.clearUnneededModes();
  }

  protected selectSuggestedOrigin(id: OriginId | typeof LIVES_AT_DESTINATION, label: string): void {
    this.patch({ livesIn: id });
    this.livesInQuery.set(label);
    this.livesInSearch.set(IDLE_CITY_SEARCH);
    this.clearUnneededModes();
  }

  protected async searchCity(
    target: 'livesIn' | 'departFrom' | 'returnTo',
    query: string,
    scope: 'popular' | 'world',
  ): Promise<void> {
    const signalMap = {
      livesIn: this.livesInSearch,
      departFrom: this.departFromSearch,
      returnTo: this.returnToSearch,
    };
    const stateSignal = signalMap[target];
    if (!query.trim()) {
      stateSignal.set(IDLE_CITY_SEARCH);
      if (target === 'livesIn') this.patch({ livesIn: null });
      if (target === 'returnTo') this.setReturnTo('');
      return;
    }
    if (scope === 'world') stateSignal.set({ scope, status: 'loading', results: [] });
    const res = await this.store.searchCities(query, scope);
    stateSignal.set({
      scope: res.scope,
      status: res.status,
      results: res.results.map((r) => ({
        name: r.name,
        countryNameEs: r.countryNameEs,
        point: r.point,
      })),
    });
  }

  protected async selectLivesInCity(result: CitySearchResult): Promise<void> {
    this.livesInQuery.set(result.name);
    this.livesInSearch.set(IDLE_CITY_SEARCH);
    if (
      this.destination() &&
      normalizeForComparison(result.name) === normalizeForComparison(this.destination())
    ) {
      this.patch({ livesIn: LIVES_AT_DESTINATION });
      this.clearUnneededModes();
      return;
    }
    const originId = await this.store.ensureOrigin({
      name: result.name,
      countryNameEs: result.countryNameEs,
      point: result.point,
    });
    if (originId) {
      this.patch({ livesIn: originId });
      this.clearUnneededModes();
    }
  }

  protected async selectDepartFromCity(result: CitySearchResult): Promise<void> {
    this.departFromQuery.set(result.name);
    this.departFromSearch.set(IDLE_CITY_SEARCH);
    if (
      this.destination() &&
      normalizeForComparison(result.name) === normalizeForComparison(this.destination())
    ) {
      this.patch({ livesIn: LIVES_AT_DESTINATION });
      this.livesInQuery.set(this.destination());
      this.clearUnneededModes();
      return;
    }
    const originId = await this.store.ensureOrigin({
      name: result.name,
      countryNameEs: result.countryNameEs,
      point: result.point,
    });
    if (originId) {
      this.patch({ livesIn: originId });
      this.livesInQuery.set(result.name);
      this.clearUnneededModes();
    }
  }

  protected selectReturnToCity(result: CitySearchResult): void {
    this.returnToQuery.set(result.name);
    this.setReturnTo(result.name);
    this.returnToSearch.set(IDLE_CITY_SEARCH);
  }

  protected clearCity(target: 'livesIn' | 'departFrom' | 'returnTo'): void {
    if (target === 'livesIn') {
      this.livesInQuery.set('');
      this.livesInSearch.set(IDLE_CITY_SEARCH);
      this.patch({ livesIn: null });
    } else if (target === 'departFrom') {
      this.departFromQuery.set('');
      this.departFromSearch.set(IDLE_CITY_SEARCH);
    } else {
      this.returnToQuery.set('');
      this.returnToSearch.set(IDLE_CITY_SEARCH);
      this.setReturnTo('');
    }
  }

  protected setRoundTripMode(value: string): void {
    const mode = (value || null) as TransportMode | null;
    this.form.update((form) => ({
      ...form,
      itinerary: { ...form.itinerary, arrivalMode: mode, departureMode: mode },
    }));
  }

  protected setStop(key: 'joinStopId' | 'leaveStopId', value: string): void {
    this.form.update((form) => ({
      ...form,
      itinerary: { ...form.itinerary, [key]: (value || null) as StopId | null },
    }));
    this.clearUnneededModes();
  }

  protected setMode(key: 'arrivalMode' | 'departureMode', value: string): void {
    this.form.update((form) => ({
      ...form,
      itinerary: { ...form.itinerary, [key]: (value || null) as TransportMode | null },
    }));
  }

  protected setReturnTo(value: string): void {
    this.form.update((form) => ({ ...form, itinerary: { ...form.itinerary, returnTo: value } }));
  }

  protected setCustomRoute(enabled: boolean): void {
    this.customRoute.set(enabled);
    if (enabled) return;
    this.returnToQuery.set('');
    this.returnToSearch.set(IDLE_CITY_SEARCH);
    this.form.update((form) => ({
      ...form,
      itinerary: {
        ...form.itinerary,
        joinStopId: null,
        leaveStopId: null,
        returnTo: '',
        departureMode: form.itinerary.arrivalMode,
      },
    }));
    this.clearUnneededModes();
  }

  private clearUnneededModes(): void {
    const needArrival = this.needsArrivalTransport();
    const needDeparture = this.needsDepartureTransport();
    if (needArrival && needDeparture) return;
    this.form.update((form) => {
      const nextArrival = needArrival ? form.itinerary.arrivalMode : null;
      const nextDeparture = needDeparture ? form.itinerary.departureMode : null;
      if (
        nextArrival === form.itinerary.arrivalMode &&
        nextDeparture === form.itinerary.departureMode
      ) {
        return form;
      }
      return {
        ...form,
        itinerary: {
          ...form.itinerary,
          arrivalMode: nextArrival,
          departureMode: nextDeparture,
        },
      };
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.personal() === 'loading') return;
    this.busy.set(true);
    this.clearUnneededModes();
    const form = this.form();
    const member = this.member();
    const error = await this.store.save(member?.id ?? null, {
      name: form.name,
      role: form.role,
      ...(this.inactive() ? {} : { status: form.status }),
      ...(this.personal() === 'ready' ? { personalData: form.personalData as PersonalData } : {}),
      livesIn: form.livesIn,
      itinerary: { ...form.itinerary, returnTo: form.itinerary.returnTo.trim() },
    });
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}
