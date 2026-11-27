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
import type { OriginId, StopId } from '@/shared/kernel/domain/ids';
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
  PERSONAL_DATA_NOTICE,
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
 * Alta y edición de un integrante (legacy M03 `#member-data-form`, l. 4322): nombre, datos personales
 * según los campos solicitados (RN-11), rol, estado y el recorrido de la persona (legacy «Recorrido de
 * esta persona», l. 4383): dónde vive, dónde se une y deja la ruta, a dónde regresa y en qué viaja. Las
 * paradas son las de la ruta de agenda, por id (C11). Las reglas las valida el dominio.
 */
@Component({
  selector: 'tr-member-form-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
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
  protected readonly notice = PERSONAL_DATA_NOTICE;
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
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly heading = computed(() =>
    this.member() ? `Editar a ${this.member()!.name}` : 'Añadir integrante',
  );
  /** Un integrante de baja no cambia de estado desde aquí: se reactiva desde su tarjeta (D-32). */
  protected readonly inactive = computed(() => this.member()?.status === 'inactive');

  constructor() {
    // Al abrir, el formulario parte del integrante o vacío.
    effect(() => {
      if (!this.visible()) return;
      const member = this.member();
      this.error.set(null);
      this.form.set({
        name: member?.name ?? '',
        role: member?.role ?? 'traveler',
        status: member && member.status !== 'inactive' ? member.status : 'confirmed',
        personalData: {
          ...emptyData(),
          ...(member?.personalData as Record<PersonalField, string>),
        },
        livesIn: member?.livesIn ?? null,
        itinerary: member?.itinerary ?? EMPTY_ITINERARY,
      });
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

  protected setLivesIn(value: string): void {
    this.patch({ livesIn: (value || null) as OriginId | typeof LIVES_AT_DESTINATION | null });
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
