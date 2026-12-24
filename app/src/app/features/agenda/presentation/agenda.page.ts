import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { filter, map } from 'rxjs';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { ApprovalGateDialogComponent } from '@/shared/ui/approval-gate-dialog.component';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { AgendaEntry } from '../domain/agenda-entry';
import type { ScheduleItem } from '../domain/schedule-builder';
import { itemTitle, shortDate, warningMessage } from './agenda-labels';
import { AgendaStore, type AgendaView } from './agenda.store';
import { DayTimelineComponent } from './day-timeline/day-timeline.component';
import { EntryDialogComponent } from './entry-dialog/entry-dialog.component';
import { ExperienceDialogComponent } from './experience-dialog/experience-dialog.component';
import { MonthGridComponent } from './month-grid/month-grid.component';
import {
  AgendaPhotoLightboxComponent,
  type AgendaPhoto,
} from './photo-lightbox/agenda-photo-lightbox.component';
import { ReviewsPanelComponent } from './reviews-panel/reviews-panel.component';
import { WeekGridComponent } from './week-grid/week-grid.component';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

const VIEWS: readonly { value: AgendaView; label: string }[] = [
  { value: 'summary', label: 'Resumen' },
  { value: 'day', label: 'Hoy / Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'reviews', label: 'Calificaciones' },
];

/**
 * Fase «Agenda» del viaje (`viajes/:tripId/agenda`, TV1-033, P21–P24, legacy `renderAgendaView`,
 * l. 12518): indicadores (días, avance, actividades y nota media), avisos del calendario y las vistas
 * Hoy/Día, Semana, Mes y Calificaciones. El calendario sale de la ruta de agenda (C2).
 */
@Component({
  selector: 'tr-agenda-page',
  imports: [
    ScrollFadeDirective,
    AgendaPhotoLightboxComponent,
    ApprovalGateDialogComponent,
    ConfirmDialogComponent,
    DayTimelineComponent,
    EntryDialogComponent,
    ExperienceDialogComponent,
    MonthGridComponent,
    NgIcon,
    ReviewsPanelComponent,
    RouterLink,
    WeekGridComponent,
    ZardBadgeComponent,
    ZardButtonComponent,
    ZardCardComponent,
  ],
  viewProviders: [provideIcons({ lucidePlus })],
  providers: [AgendaStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda.page.html',
})
export class AgendaPage {
  protected readonly access = inject(TripPermissions);
  protected readonly store = inject(AgendaStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly contextualAction = inject(ContextualActionService);
  protected readonly views = VIEWS;
  protected readonly warningMessage = warningMessage;
  protected readonly shortDate = shortDate;

  protected readonly entryOpen = signal(false);
  protected readonly editing = signal<AgendaEntry | null>(null);
  protected readonly entryDate = signal<LocalDate | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly toRemove = signal<AgendaEntry | null>(null);
  protected readonly rateOpen = signal(false);
  protected readonly rating = signal<ScheduleItem | null>(null);
  protected readonly photoOpen = signal(false);
  protected readonly photos = signal<readonly AgendaPhoto[]>([]);
  protected readonly photoStart = signal(0);
  protected readonly approveOpen = signal(false);
  /** Elección del usuario; sin ella, el aviso se pliega solo cuando no queda nada pendiente. */
  protected readonly checklistToggled = signal<boolean | null>(null);
  protected readonly checklistWasPending = signal(false);
  protected readonly checklistDismissed = signal(false);

  protected readonly agenda = computed(() => this.store.agenda());
  protected readonly hasDates = computed(() => {
    const trip = this.agenda()?.trip;
    return Boolean(trip?.startDate && trip?.endDate);
  });
  protected readonly checklistPending = computed(
    () => !this.store.routeApproved() || !this.hasDates(),
  );
  protected readonly extraWarnings = computed(() =>
    (this.agenda()?.schedule.warnings ?? []).filter((w) => w.kind !== 'no-start-date'),
  );
  protected readonly checklistCollapsed = computed(
    () => this.checklistToggled() ?? !this.checklistPending(),
  );
  protected readonly showChecklist = computed(
    () =>
      !this.checklistDismissed() &&
      (this.checklistPending() || this.checklistWasPending() || this.extraWarnings().length > 0),
  );
  protected readonly dates = computed(() => {
    const trip = this.agenda()?.trip;
    return trip?.startDate && trip.endDate
      ? `${shortDate(trip.startDate)} – ${shortDate(trip.endDate)}`
      : 'Fechas flexibles';
  });

  /** `:tripId` de la ruta o de sus antecesoras (la fase cuelga de `viajes/:tripId`). */
  protected readonly tripId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map(() =>
        this.route.pathFromRoot.map((r) => r.snapshot.paramMap.get('tripId')).find(Boolean),
      ),
    ),
    { initialValue: null },
  );

  constructor() {
    effect(() => {
      const id = this.tripId();
      if (id) void this.store.open(id as TripId);
    });
    effect((onCleanup) => {
      const agenda = this.agenda();
      if (this.store.state() !== 'ready' || !agenda || !this.access.can('agenda.edit')) return;
      const view = this.store.view();
      const cleanup = this.contextualAction.register({
        scope: 'agenda',
        label: view === 'reviews' ? 'Reseña' : 'Actividad',
        disabled: false,
        action: () => this.onPrimaryAction(),
      });
      onCleanup(cleanup);
    });
    effect(() => {
      if (this.store.state() === 'ready' && this.checklistPending()) {
        this.checklistWasPending.set(true);
      }
    });
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        if (!e.urlAfterRedirects.includes('(modal:')) {
          void this.store.refresh();
        }
      });
  }

  protected openApprovalModal(): void {
    this.approveOpen.set(true);
    void this.store.loadGateSnapshot();
  }

  protected async confirmApproveRoute(): Promise<void> {
    const ok = await this.store.approveRoute();
    if (ok) this.approveOpen.set(false);
  }

  protected onPrimaryAction(): void {
    const agenda = this.agenda();
    if (!agenda) return;
    if (this.store.view() === 'reviews') {
      const items = agenda.schedule.days.flatMap((d) => d.items);
      const target =
        items.find((item) => !this.store.experienceOf(item)?.rating) ?? items[0] ?? null;
      if (target) {
        this.rate(target);
        return;
      }
    }
    this.addEntry(this.store.selectedDate());
  }

  protected addEntry(date: LocalDate): void {
    this.editing.set(null);
    this.entryDate.set(date);
    this.entryOpen.set(true);
  }

  protected editEntry(id: AgendaEntryId): void {
    const entry = this.store.entryOf(id);
    if (!entry) return;
    this.editing.set(entry);
    this.entryOpen.set(true);
  }

  protected askRemove(id: AgendaEntryId): void {
    const entry = this.store.entryOf(id);
    if (!entry) return;
    this.toRemove.set(entry);
    this.confirmOpen.set(true);
  }

  protected remove(): void {
    const entry = this.toRemove();
    if (entry) void this.store.removeEntry(entry);
  }

  protected rate(item: ScheduleItem): void {
    this.rating.set(item);
    this.rateOpen.set(true);
  }

  /**
   * Abre el visor (M11) en la foto de `item`, con todas las fotos del viaje en el orden del calendario
   * para pasar de una a otra con ← →.
   */
  protected viewPhoto(item: ScheduleItem): void {
    const photo = this.store.experienceOf(item)?.photo;
    if (!photo) return;
    const photos = (this.agenda()?.progress.rated ?? []).flatMap(({ item: rated, experience }) =>
      experience.photo ? [{ fileId: experience.photo.fileId, alt: this.photoAlt(rated) }] : [],
    );
    let start = photos.findIndex((p) => p.fileId === photo.fileId);
    if (start < 0) {
      photos.unshift({ fileId: photo.fileId, alt: this.photoAlt(item) });
      start = 0;
    }
    this.photos.set(photos);
    this.photoStart.set(start);
    this.photoOpen.set(true);
  }

  private photoAlt(item: ScheduleItem): string {
    const stop = item.stopId ? (this.store.stopNames().get(item.stopId) ?? null) : null;
    return `Foto: ${itemTitle(item, stop)}`;
  }

  /** Flechas izquierda y derecha entre pestañas (patrón APG «tabs»). */
  protected onTabKeydown(event: KeyboardEvent, index: number): void {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + VIEWS.length) % VIEWS.length;
    this.store.setView(VIEWS[next]!.value);
    const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role="tab"]',
    );
    tabs?.item(next)?.focus();
  }
}
