import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { DatePipe, DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideArrowUp,
  lucideCalendarDays,
  lucideList,
  lucideMap,
  lucideMapPinned,
  lucidePlus,
  lucideRows2,
  lucideScale,
  lucideTicket,
} from '@ng-icons/lucide';
import { TripExportMenuComponent } from '@/features/reporting/ui';
import { GetTripCoverQuery, GetTripQuery } from '@/features/trips/public-api';
import { BlobImageComponent } from '@/shared/ui/lightbox/blob-image.component';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';
import { ConnectivityService } from '../shell/connectivity.service';
import { TRIP_PHASES } from '../shell/nav-items';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { shortDate } from '@/shared/i18n/dates';
import { PAGE_TEXTS } from '@/shared/i18n/page.texts';
import { TRIP_WORKSPACE_TEXTS } from './trip-workspace.texts';

type TripHeader =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'unreadable' }
  | { kind: 'ready'; title: string };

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
    DatePipe,
    NgIcon,
    BlobImageComponent,
    TripExportMenuComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideArrowLeft,
      lucideArrowUp,
      lucideList,
      lucideMap,
      lucideMapPinned,
      lucideRows2,
      lucideTicket,
      lucideCalendarDays,
      lucideScale,
      lucidePlus,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-workspace.component.html',
})
export default class TripWorkspaceComponent {
  /** Vinculado desde el parámetro `:tripId` (withComponentInputBinding). */
  readonly tripId = input.required<string>();
  protected readonly t = TRIP_WORKSPACE_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly pages = PAGE_TEXTS();
  protected readonly phases = TRIP_PHASES;
  protected readonly contextualAction = inject(ContextualActionService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly permissions = inject(TripPermissions);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly getTrip = inject(GetTripQuery);
  private readonly accounts = inject(AccountTrips, { optional: true });
  private readonly copy = inject(AccountCopy, { optional: true });
  private readonly getCover = inject(GetTripCoverQuery);
  protected readonly header = signal<TripHeader>({ kind: 'loading' });
  protected readonly cover = signal<Blob | null>(null);
  protected readonly tripMeta = signal('');
  /** Fecha de la parte más antigua de la copia que se está viendo (TV2-022). */
  protected readonly copiedAt = signal<number | null>(null);
  protected readonly isCompactVisible = signal(false);
  protected readonly isScrolled = signal(false);
  /** El ↑ de la cabecera fija aparece pasados 300 px. */
  protected readonly pastFold = signal(false);
  private readonly heroSentinel = viewChild<ElementRef<HTMLElement>>('heroSentinel');
  private coverFileId: string | null = null;
  private loads = 0;
  /** Modal «Editar viaje»; `null` si su rol no lo permite. */
  protected readonly editLink = computed(() =>
    this.permissions.can('trip.define')
      ? ['/', { outlets: { modal: ['editar-viaje', this.tripId()] } }]
      : null,
  );
  protected readonly title = () => {
    const h = this.header();
    return h.kind === 'ready' ? h.title : '';
  };

  constructor() {
    // Recarga al cambiar de viaje y tras cada navegación (p. ej. al cerrar el modal de edición M02).
    effect(() => {
      this.permissions.enter(this.tripId());
      void this.load(this.tripId());
    });
    // La red también se puede perder con el viaje ya abierto.
    effect((onCleanup) => {
      const id = this.tripId();
      const account = this.permissions.fromCopy() ? this.accounts?.account() : null;
      let current = true;
      onCleanup(() => (current = false));
      this.copiedAt.set(null);
      if (!account) return;
      void this.copy?.savedAt(account, id).then(
        (at) => current && this.copiedAt.set(at),
        () => undefined,
      );
    });
    this.destroyRef.onDestroy(() => this.permissions.enter(null));
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.isCompactVisible.set(false);
        this.isScrolled.set(false);
        this.pastFold.set(false);
        void this.load(this.tripId());
      });

    afterNextRender(() => {
      const win = this.document.defaultView;
      if (!win) return;
      const onScroll = () => {
        this.isScrolled.set(win.scrollY > 24);
        this.pastFold.set(win.scrollY > 300);
      };
      onScroll();
      win.addEventListener('scroll', onScroll, { passive: true });
      this.destroyRef.onDestroy(() => win.removeEventListener('scroll', onScroll));

      const target = this.heroSentinel()?.nativeElement;
      if (!target || typeof IntersectionObserver === 'undefined') return;
      const globalHeaderPx = win.innerWidth >= 1024 ? 84 : 48;
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isCompactVisible.set(
            !entry.isIntersecting && entry.boundingClientRect.top < globalHeaderPx,
          );
        },
        { rootMargin: `-${globalHeaderPx}px 0px 0px 0px`, threshold: 0 },
      );
      observer.observe(target);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private async load(id: string): Promise<void> {
    const attempt = ++this.loads;
    try {
      const trip = await this.getTrip.execute(id as TripId);
      if (attempt !== this.loads) return;
      this.header.set(trip ? { kind: 'ready', title: trip.definition.title } : { kind: 'missing' });
      if (trip) {
        const { start, end } = trip.definition.dates;
        const dates = start && end ? `${shortDate(start)} – ${shortDate(end)}` : this.t.noDates;
        const members =
          trip.members.length > 0
            ? this.t.members(trip.members.length, trip.definition.membersMax)
            : this.t.noMembers(trip.definition.membersMin, trip.definition.membersMax);
        this.tripMeta.set(`${dates} · ${members} · ${trip.definition.baseCurrency}`);
      } else {
        this.tripMeta.set('');
      }
      const fileId = trip?.definition.cover?.fileId ?? null;
      if (fileId === this.coverFileId) return;
      this.coverFileId = fileId;
      const blob = trip && fileId ? await this.getCover.execute(trip) : null;
      if (attempt === this.loads) this.cover.set(blob);
    } catch {
      if (attempt !== this.loads) return;
      this.header.set({ kind: this.accounts?.has(id) ? 'unreadable' : 'missing' });
      this.coverFileId = null;
      this.cover.set(null);
    }
  }

  /** Tocar el título de la barra fija sube al principio (gesto estándar de iOS/Android). */
  protected scrollToTop(): void {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }
}
