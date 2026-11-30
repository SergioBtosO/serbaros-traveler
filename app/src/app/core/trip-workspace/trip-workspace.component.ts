import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCalendarDays,
  lucideMap,
  lucideScale,
  lucideTicket,
} from '@ng-icons/lucide';
import { TripExportMenuComponent } from '@/features/reporting/ui';
import { GetTripCoverQuery, GetTripQuery } from '@/features/trips/public-api';
import { BlobImageComponent } from '@/shared/ui/lightbox/blob-image.component';
import type { TripId } from '@/shared/kernel/domain/ids';
import { TRIP_PHASES } from '../shell/nav-items';

type TripHeader = { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; title: string };

/**
 * Espacio de un viaje con su selector de fases (Planificador, Reservas, Agenda, Balance). Es el destino
 * de los enlaces internos (J24) y de las notificaciones (TV1-019): muestra el título del viaje real y
 * «Editar viaje» (modal M02), o un aviso si el viaje ya no existe. Las fases llegan en S04–S06.
 * Con portada (RN-07), la cabecera es un banner con la imagen de fondo, como los «hero» del legacy
 * (l. 8321, 9676). Solo se vuelve a leer el binario si cambia el `fileId` de la portada.
 * El menú «Exportar» (TV1-037) va junto a «Editar viaje», como el legacy (`workspace-only`).
 */
@Component({
  selector: 'tr-trip-workspace',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    BlobImageComponent,
    TripExportMenuComponent,
  ],
  viewProviders: [
    provideIcons({ lucideArrowLeft, lucideMap, lucideTicket, lucideCalendarDays, lucideScale }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-workspace.component.html',
})
export default class TripWorkspaceComponent {
  /** Vinculado desde el parámetro `:tripId` (withComponentInputBinding). */
  readonly tripId = input.required<string>();
  protected readonly phases = TRIP_PHASES;
  private readonly getTrip = inject(GetTripQuery);
  private readonly getCover = inject(GetTripCoverQuery);
  protected readonly header = signal<TripHeader>({ kind: 'loading' });
  protected readonly cover = signal<Blob | null>(null);
  private coverFileId: string | null = null;
  private loads = 0;
  protected readonly title = () => {
    const h = this.header();
    return h.kind === 'ready' ? h.title : '';
  };

  constructor() {
    // Recarga al cambiar de viaje y tras cada navegación (p. ej. al cerrar el modal de edición M02).
    effect(() => void this.load(this.tripId()));
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => void this.load(this.tripId()));
  }

  private async load(id: string): Promise<void> {
    const attempt = ++this.loads;
    try {
      const trip = await this.getTrip.execute(id as TripId);
      if (attempt !== this.loads) return;
      this.header.set(trip ? { kind: 'ready', title: trip.definition.title } : { kind: 'missing' });
      const fileId = trip?.definition.cover?.fileId ?? null;
      if (fileId === this.coverFileId) return;
      this.coverFileId = fileId;
      const blob = trip && fileId ? await this.getCover.execute(trip) : null;
      if (attempt === this.loads) this.cover.set(blob);
    } catch {
      if (attempt !== this.loads) return;
      this.header.set({ kind: 'missing' });
      this.coverFileId = null;
      this.cover.set(null);
    }
  }
}
