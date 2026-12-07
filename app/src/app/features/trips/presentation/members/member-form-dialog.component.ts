import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import {
  CityComboboxComponent,
  IDLE_CITY_SEARCH,
  type CitySearchResult,
  type CitySearchState,
} from '@/shared/ui/city-combobox/city-combobox.component';
import type { StopId } from '@/shared/kernel/domain/ids';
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
  car: 'Auto',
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
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent, CityComboboxComponent],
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

  protected readonly form = signal<MemberFormValue>({
    name: '',
    role: 'traveler',
    status: 'confirmed',
    personalData: emptyData(),
    livesIn: null,
    itinerary: EMPTY_ITINERARY,
  });
  protected readonly customRoute = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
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
    // Al abrir, el formulario parte del integrante o vacío.
    effect(() => {
      if (!this.visible()) return;
      const member = this.member();
      this.error.set(null);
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
    });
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
      return;
    }
    const originId = await this.store.ensureOrigin({
      name: result.name,
      countryNameEs: result.countryNameEs,
      point: result.point,
    });
    if (originId) this.patch({ livesIn: originId });
  }

  protected async selectDepartFromCity(result: CitySearchResult): Promise<void> {
    this.departFromQuery.set(result.name);
    this.departFromSearch.set(IDLE_CITY_SEARCH);
    const originId = await this.store.ensureOrigin({
      name: result.name,
      countryNameEs: result.countryNameEs,
      point: result.point,
    });
    if (originId) this.patch({ livesIn: originId });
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

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    const form = this.form();
    const member = this.member();
    const error = await this.store.save(member?.id ?? null, {
      name: form.name,
      role: form.role,
      ...(this.inactive() ? {} : { status: form.status }),
      personalData: form.personalData as PersonalData,
      livesIn: form.livesIn,
      itinerary: { ...form.itinerary, returnTo: form.itinerary.returnTo.trim() },
    });
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}
