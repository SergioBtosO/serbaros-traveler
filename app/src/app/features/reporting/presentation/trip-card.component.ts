import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarCheck,
  lucideCalendarDays,
  lucideCloud,
  lucideCloudUpload,
  lucideCopy,
  lucideDownload,
  lucideMap,
  lucideMoreVertical,
  lucidePencil,
  lucideScale,
  lucideTrash2,
  lucideUsers,
} from '@ng-icons/lucide';
import { ZardAvatarComponent } from '@/shared/components/avatar';
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { Clock } from '@/shared/kernel/application/clock';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { BlobImageComponent } from '@/shared/ui/lightbox/blob-image.component';
import { TripCoverSource } from '../application/trip-cover-source';
import type { TripMetrics } from '../domain/dashboard-summary';
import { formatTripAmount, tripDateLabel } from './trip-format';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

/**
 * Tarjeta de viaje de Mis viajes (P03, pantalla de inicio tras D-63; legacy `renderDashboard` l. 9160-9305):
 * editar, duplicar y eliminar; integrantes; distancia, estimado por persona y grupo; Planificador,
 * Reservas, Agenda y Balance.
 * Editar abre el modal M02 de trips por su URL (`editar-viaje/:id` en el outlet `modal`). Duplicar y
 * eliminar se emiten: la página confirma el borrado (D-21) y llama al store.
 * Lleva la portada (RN-07) de fondo en la cabecera, como el legacy (l. 9224); se vuelve a leer
 * cuando cambia `updatedAt`, es decir, tras editar el viaje.
 */
@Component({
  selector: 'tr-trip-card',
  imports: [
    RouterLink,
    NgIcon,
    ZardAvatarComponent,
    ZardBadgeComponent,
    ZardButtonComponent,
    ZardCardComponent,
    ...ZardDropdownImports,
    BlobImageComponent,
  ],
  viewProviders: [
    provideIcons({
      lucidePencil,
      lucideCloud,
      lucideCloudUpload,
      lucideCopy,
      lucideDownload,
      lucideMoreVertical,
      lucideTrash2,
      lucideUsers,
      lucideMap,
      lucideCalendarCheck,
      lucideCalendarDays,
      lucideScale,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-card.component.html',
})
export class TripCardComponent {
  protected readonly access = inject(TripPermissions);
  readonly trip = input.required<TripMetrics>();
  readonly duplicate = output<TripMetrics>();
  readonly remove = output<TripMetrics>();

  private readonly covers = inject(TripCoverSource);
  private readonly clock = inject(Clock, { optional: true });
  private readonly router = inject(Router);
  private readonly accounts = inject(AccountTrips, { optional: true });
  /** Vive en la cuenta: no entra en el respaldo de este dispositivo. */
  protected readonly inAccount = computed(() => this.accounts?.has(this.trip().id) ?? false);
  protected readonly cover = signal<Blob | null>(null);

  protected canUpload(): boolean {
    return !!this.accounts?.signedIn() && !this.accounts.copying() && !this.inAccount();
  }

  /** Se subió desde aquí: los adjuntos que no fueran siguen en el original (TV2-027). */
  protected canAttach(): boolean {
    return (
      !this.accounts?.copying() &&
      this.access.hasOriginalHere(this.trip().id) &&
      this.access.canIn(this.trip().id, 'trip.define')
    );
  }

  protected readonly dates = computed(() =>
    tripDateLabel(this.trip().startDate, this.trip().endDate),
  );
  protected readonly geoSummary = computed(() => {
    const c = this.trip().countryIds.length;
    const s = this.trip().stops;
    return `${c} ${c === 1 ? 'país' : 'países'} · ${s} ${s === 1 ? 'parada' : 'paradas'}`;
  });
  protected readonly temporal = computed(() => {
    const t = this.trip();
    const today = this.clock?.today() ?? (new Date().toISOString().slice(0, 10) as LocalDate);
    if (t.routeApproved === false || (!t.startDate && !t.endDate)) {
      return { kind: 'draft' as const, label: '📝 Borrador', highlight: false };
    }
    if (t.startDate && t.startDate <= today && (!t.endDate || t.endDate >= today)) {
      return { kind: 'ongoing' as const, label: 'En curso', highlight: true };
    }
    if (t.startDate && t.startDate > today) {
      const days = Math.round(
        (Date.parse(`${t.startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
      );
      return {
        kind: 'upcoming' as const,
        label: `Empieza en ${days} ${days === 1 ? 'día' : 'días'}`,
        highlight: true,
      };
    }
    return { kind: 'past' as const, label: 'Finalizado', highlight: false };
  });
  protected readonly avatarSlots = computed(() => {
    const total = this.trip().travelers;
    const maxVisible = total > 4 ? 3 : 4;
    const provided = this.trip().travelerAvatars;
    if (provided && provided.length > 0) return provided.slice(0, maxVisible);
    const count = Math.min(total, maxVisible);
    return Array.from({ length: count }, (_, i) => ({
      initials: `V${i + 1}`,
      color: '',
    }));
  });
  protected readonly extraAvatars = computed(() => {
    const extra = this.trip().travelers - this.avatarSlots().length;
    return extra > 0 ? extra : 0;
  });
  protected readonly avatarTooltip = computed(() => {
    const names = (this.trip().travelerAvatars ?? [])
      .map((a) => a.name)
      .filter((n): n is string => Boolean(n));
    if (names.length === 0) {
      return `Integrantes: ${this.trip().travelers} de ${this.trip().membersMax}`;
    }
    const extra = this.trip().travelers - names.length;
    return extra > 0 ? `${names.join(', ')} y ${extra} más` : names.join(', ');
  });

  protected openPrimary(): void {
    const route = this.temporal().highlight ? 'agenda' : 'planificador';
    void this.router.navigate(['/viajes', this.trip().id, route]);
  }
  protected readonly km = computed(() =>
    this.trip().distanceKm.toLocaleString('es-ES', {
      useGrouping: 'always' as unknown as boolean,
    }),
  );
  protected readonly perPerson = computed(() =>
    formatTripAmount(this.trip().perPersonEurCents, this.trip().currency),
  );
  protected readonly group = computed(() =>
    formatTripAmount(this.trip().groupTotalEurCents, this.trip().currency),
  );
  private readonly coverKey = computed(() => `${this.trip().id}@${this.trip().updatedAt}`);

  constructor() {
    effect((onCleanup) => {
      this.coverKey();
      // Si la lectura termina después de otro cambio de viaje o de destruir la tarjeta, se descarta.
      let stale = false;
      onCleanup(() => (stale = true));
      void this.covers.cover(this.trip().id).then(
        (blob) => !stale && this.cover.set(blob),
        () => !stale && this.cover.set(null),
      );
    });
  }
}
