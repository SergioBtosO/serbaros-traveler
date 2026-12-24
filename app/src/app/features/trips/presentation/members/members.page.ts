import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucidePencil,
  lucidePlus,
  lucideRotateCcw,
  lucideSlidersHorizontal,
  lucideTrash2,
  lucideUserMinus,
} from '@ng-icons/lucide';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardButtonComponent } from '@/shared/components/button';
import type { TripId } from '@/shared/kernel/domain/ids';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { Member } from '../../domain/member';
import {
  initials,
  ACCOUNT_PERSONAL_DATA_NOTICE,
  PERSONAL_DATA_NOTICE,
  ROLE_LABELS,
  STATUS_LABELS,
} from './member-labels';
import { MemberFieldsDialogComponent } from './member-fields-dialog.component';
import { MemberFormDialogComponent } from './member-form-dialog.component';
import { MembersStore } from './members.store';
import { MyDataDialogComponent } from './my-data-dialog.component';
import { tripIdFrom } from '../trip-route-param';
import { describeSpan, travelerSpan } from '../../domain/traveler-span';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Integrantes del viaje (TV1-029, P11, legacy `#panel-members`, l. 2572): alta, edición, confirmado o
 * pendiente, baja (D-16) y reactivación (D-32), borrado con confirmación (D-21) y datos solicitados
 * (RN-11) con el texto honesto de D-23. El recorrido de cada persona llega con los orígenes.
 */
@Component({
  selector: 'tr-members-page',
  imports: [
    ConfirmDialogComponent,
    DatePipe,
    MemberFieldsDialogComponent,
    MemberFormDialogComponent,
    MyDataDialogComponent,
    NgIcon,
    ZardButtonComponent,
  ],
  viewProviders: [
    provideIcons({
      lucidePencil,
      lucidePlus,
      lucideRotateCcw,
      lucideSlidersHorizontal,
      lucideTrash2,
      lucideUserMinus,
    }),
  ],
  providers: [MembersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './members.page.html',
})
export class MembersPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(MembersStore);
  protected readonly roles = ROLE_LABELS;
  protected readonly statuses = STATUS_LABELS;
  protected readonly notice = computed(() =>
    this.store.inAccount() ? ACCOUNT_PERSONAL_DATA_NOTICE : PERSONAL_DATA_NOTICE,
  );
  protected readonly initials = initials;

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Member | null>(null);
  protected readonly fieldsOpen = signal(false);
  /** Su propia ficha, para quien no administra el viaje: solo puede cambiar sus datos personales. */
  protected readonly mine = computed(
    () => this.store.members().find((m) => m.id === this.access.myMemberId()) ?? null,
  );
  protected readonly myDataOpen = signal(false);
  /** Integrante a borrar. Se conserva al cerrar el diálogo: `confirmed` llega después de cerrarse. */
  protected readonly toDelete = signal<Member | null>(null);
  protected readonly deleteOpen = signal(false);

  private readonly tripId = toSignal(tripIdFrom(inject(ActivatedRoute)), { initialValue: null });
  private readonly contextualAction = inject(ContextualActionService);

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
    effect((onCleanup) => {
      if (!this.access.can('trip.people')) return;
      const cleanup = this.contextualAction.register({
        scope: 'planner-members',
        label: 'Integrante',
        disabled: false,
        action: () => this.add(),
      });
      onCleanup(cleanup);
    });
  }

  protected add(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected edit(member: Member): void {
    this.editing.set(member);
    this.formOpen.set(true);
  }

  /** Color del estado: verde confirmado, ámbar pendiente (legacy `data-ws-trv-toggle`). */
  protected statusClass(status: Member['status']): string {
    return status === 'confirmed'
      ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
      : 'border-amber-500 text-amber-700 dark:text-amber-300';
  }

  /**
   * Resumen del recorrido (legacy `renderMemberRouteLine`, l. 13862): «Madrid → 1 parada → Roma»,
   * «Ruta completa» o «2 de 4 paradas» y los avisos si una parada ya no está en la ruta (RN-18).
   */
  protected routeOf(member: Member): { route: string; tag: string; warnings: readonly string[] } {
    const stops = this.store.stops();
    const span = travelerSpan(member, this.store.origins(), stops);
    return { ...describeSpan(span, stops), warnings: span.warnings };
  }

  /** Si el integrante vive en el inicio de la ruta (destino o un origen con el mismo nombre). */
  private livesAtRouteStart(member: Member): boolean {
    if (member.livesIn === 'destination') return true;
    const firstStop = this.store.stops()[0];
    if (!firstStop || !member.livesIn) return false;
    const originName = this.store.origins().find((o) => o.id === member.livesIn)?.name;
    if (!originName) return false;
    const joinStopId = member.itinerary.joinStopId;
    const joinsAtStart = !joinStopId || joinStopId === firstStop.id;
    return (
      joinsAtStart && normalizeForComparison(originName) === normalizeForComparison(firstStop.name)
    );
  }

  /** Dónde vive (legacy: chip de la casa o «Sin origen»). */
  protected home(member: Member): string {
    if (this.livesAtRouteStart(member)) {
      const destination = this.store.stops()[0]?.name;
      return destination ? `${destination} (destino)` : 'El destino';
    }
    return this.store.origins().find((o) => o.id === member.livesIn)?.name ?? '';
  }

  /** Badge compacto de origen/regreso y transporte para la tarjeta (ej. «Medellín · ✈️ Avión» o «Madrid · Local»). */
  protected travelBadge(member: Member): string {
    const city = this.home(member);
    if (!city) return 'Sin origen';
    const returnCity = member.itinerary.returnTo.trim();
    if (this.livesAtRouteStart(member) && !returnCity) {
      const destName = this.store.stops()[0]?.name ?? 'Destino';
      return `${destName} · Local`;
    }
    const mode =
      member.itinerary.arrivalMode ??
      this.store.origins().find((o) => o.id === member.livesIn)?.preferences.arrivalMode ??
      'plane';
    const modeLabels: Record<string, string> = {
      plane: '✈️ Avión',
      train: '🚆 Tren',
      bus: '🚌 Bus',
      car: '🚗 Automóvil',
      moto: '🏍️ Moto',
      walk: '🚶 Caminando',
      ship: '🚢 Barco',
    };
    const cityPart = returnCity && returnCity !== city ? `${city} → ${returnCity}` : city;
    return `${cityPart} · ${modeLabels[mode] ?? '✈️ Avión'}`;
  }

  protected place(member: Member): string {
    return [member.personalData.city, member.personalData.country].filter(Boolean).join(', ');
  }

  protected askDelete(member: Member): void {
    this.toDelete.set(member);
    this.deleteOpen.set(true);
  }

  protected confirmDelete(): void {
    const member = this.toDelete();
    if (member) void this.store.remove(member);
  }
}
