import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardEmptyComponent } from '@/shared/components/empty';
import type { AgendaEntryId, FileId, TripId } from '@/shared/kernel/domain/ids';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import type { AgendaEntry } from '../domain/agenda-entry';
import type { ScheduleItem } from '../domain/schedule-builder';
import { itemTitle, shortDate, warningMessage } from './agenda-labels';
import { AgendaStore, type AgendaView } from './agenda.store';
import { DayTimelineComponent } from './day-timeline/day-timeline.component';
import { EntryDialogComponent } from './entry-dialog/entry-dialog.component';
import { ExperienceDialogComponent } from './experience-dialog/experience-dialog.component';
import { MonthGridComponent } from './month-grid/month-grid.component';
import { PhotoViewerComponent } from './photo-viewer.component';
import { ReviewsPanelComponent } from './reviews-panel/reviews-panel.component';
import { WeekGridComponent } from './week-grid/week-grid.component';

const VIEWS: readonly { value: AgendaView; label: string }[] = [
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
    ConfirmDialogComponent,
    DayTimelineComponent,
    EntryDialogComponent,
    ExperienceDialogComponent,
    MonthGridComponent,
    PhotoViewerComponent,
    ReviewsPanelComponent,
    WeekGridComponent,
    ZardButtonComponent,
    ZardEmptyComponent,
  ],
  providers: [AgendaStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda.page.html',
})
export class AgendaPage {
  protected readonly store = inject(AgendaStore);
  private readonly route = inject(ActivatedRoute);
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
  protected readonly photoId = signal<FileId | null>(null);
  protected readonly photoTitle = signal('');

  protected readonly agenda = computed(() => this.store.agenda());
  protected readonly dates = computed(() => {
    const trip = this.agenda()?.trip;
    return trip?.startDate && trip.endDate
      ? `${shortDate(trip.startDate)} – ${shortDate(trip.endDate)}`
      : 'Fechas flexibles';
  });

  /** `:tripId` de la ruta o de sus antecesoras (la fase cuelga de `viajes/:tripId`). */
  private readonly tripId = toSignal(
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

  protected viewPhoto(item: ScheduleItem): void {
    const photo = this.store.experienceOf(item)?.photo;
    if (!photo) return;
    const stop = item.stopId ? (this.store.stopNames().get(item.stopId) ?? null) : null;
    this.photoId.set(photo.fileId);
    this.photoTitle.set(itemTitle(item, stop));
    this.photoOpen.set(true);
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
