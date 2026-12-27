import { computed, inject, Injectable, signal } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { AgendaEntryId, FileId, TripId } from '@/shared/kernel/domain/ids';
import type { Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
  type ApprovalGateCheckKey,
  type ApprovalGateSnapshot,
} from '@/shared/kernel/application/approval-gate';
import {
  AddAgendaEntry,
  RemoveAgendaEntry,
  UpdateAgendaEntry,
} from '../application/agenda-entry.use-cases';
import { ConsumeLegacyAgendaPayload } from '../application/consume-legacy-agenda.use-case';
import {
  GetExperiencePhoto,
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from '../application/experience.use-cases';
import { GetTripAgendaQuery, type TripAgenda } from '../application/get-trip-agenda.query';
import type { AgendaEntry, AgendaEntryDraft } from '../domain/agenda-entry';
import type { Experience, ExperiencePatch } from '../domain/experience';
import { addDays, addMonths, startOfMonth, startOfWeek } from '../domain/local-date';
import type { ScheduleDay, ScheduleItem } from '../domain/schedule-builder';
import { serializeScheduleItemKey } from '../domain/schedule-item-key';
import { agendaErrorMessage } from './agenda-labels';

export type AgendaView = 'summary' | 'day' | 'week' | 'month' | 'reviews';
type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado de la fase Agenda (TV1-033, P21–P24). Al abrir un viaje consume, si lo hay, el payload legacy
 * de la agenda (idempotente) y después lee la agenda derivada. Cada acción vuelve a leerla: el
 * calendario no se guarda.
 */
@Injectable()
export class AgendaStore {
  private readonly clock = inject(Clock);
  private readonly getAgenda = inject(GetTripAgendaQuery);
  private readonly consumeLegacy = inject(ConsumeLegacyAgendaPayload);
  private readonly addEntry = inject(AddAgendaEntry);
  private readonly updateEntry = inject(UpdateAgendaEntry);
  private readonly deleteEntry = inject(RemoveAgendaEntry);
  private readonly updateExperience = inject(UpdateExperience);
  private readonly setExperiencePhoto = inject(SetExperiencePhoto);
  private readonly removeExperiencePhoto = inject(RemoveExperiencePhoto);
  private readonly getPhoto = inject(GetExperiencePhoto);
  private readonly approvalReader = inject(RouteApprovalReader);
  private readonly approvalCommands = inject(RouteApprovalCommands);

  private tripId: TripId | null = null;

  readonly today = signal<LocalDate>(this.clock.today());
  readonly agenda = signal<TripAgenda | null>(null);
  readonly state = signal<LoadState>('loading');
  /** D-70: «no aprobado» hasta que la puerta de Reservas diga lo contrario. */
  readonly routeApproved = signal(false);
  readonly gateSnapshot = signal<ApprovalGateSnapshot | null>(null);
  readonly approvingRoute = signal(false);
  readonly approvalNotice = signal<string | null>(null);
  readonly view = signal<AgendaView>('day');
  readonly selectedDate = signal<LocalDate>(this.clock.today());
  readonly weekStart = signal<LocalDate>(startOfWeek(this.clock.today()));
  readonly monthCursor = signal<LocalDate>(startOfMonth(this.clock.today()));
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);
  readonly legacyNotice = signal<string | null>(null);

  readonly days = computed(() => this.agenda()?.schedule.days ?? []);
  readonly dayMap = computed(() => new Map(this.days().map((d) => [d.date, d])));
  readonly selectedDay = computed<ScheduleDay>(
    () =>
      this.dayMap().get(this.selectedDate()) ?? {
        date: this.selectedDate(),
        dayNumber: null,
        stop: null,
        items: [],
      },
  );
  readonly hasToday = computed(() => this.dayMap().has(this.today()));
  readonly stopNames = computed(
    () => new Map(this.days().flatMap((d) => (d.stop ? [[d.stop.id, d.stop.name] as const] : []))),
  );

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    this.legacyNotice.set(null);
    const consumed = await this.consumeLegacy.execute(tripId);
    if (this.tripId !== tripId) return;
    if (!consumed.ok) {
      this.legacyNotice.set(
        'No se pudo traer la agenda de la versión anterior. Se volverá a intentar al abrirla; no se ha perdido nada.',
      );
    } else if (consumed.value.status === 'consumed') {
      this.announcement.set('Se ha traído la agenda de la versión anterior.');
    }
    await this.reload(true);
  }

  async refresh(): Promise<void> {
    await this.reload(false);
    if (this.gateSnapshot() !== null) await this.loadGateSnapshot();
  }

  private async reload(initial = false): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    try {
      const [agenda, approved] = await Promise.all([
        this.getAgenda.execute(tripId),
        this.approvalReader.isApproved(tripId),
      ]);
      if (this.tripId !== tripId) return;
      this.routeApproved.set(approved);
      this.agenda.set(agenda);
      this.state.set(agenda ? 'ready' : 'missing');
      if (agenda && initial) {
        const days = agenda.schedule.days;
        const today = this.today();
        this.select(days.some((d) => d.date === today) ? today : (days[0]?.date ?? today));
      }
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  async loadGateSnapshot(): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    const snap = await this.approvalReader.gateSnapshot(tripId);
    if (this.tripId === tripId) this.gateSnapshot.set(snap);
  }

  async toggleGateCheck(check: ApprovalGateCheckKey, value: boolean): Promise<void> {
    const tripId = this.tripId;
    if (!tripId) return;
    await this.approvalCommands.toggleGateCheck(tripId, check, value);
    await Promise.all([this.loadGateSnapshot(), this.reload(false)]);
  }

  async approveRoute(): Promise<boolean> {
    const tripId = this.tripId;
    if (!tripId || this.approvingRoute()) return false;
    this.approvingRoute.set(true);
    this.error.set(null);
    try {
      const result = await this.approvalCommands.approve(tripId);
      if (this.tripId !== tripId) return false;
      if (!result.ok) {
        this.error.set(result.error.message);
        return false;
      }
      this.routeApproved.set(true);
      await this.reload();
      this.approvalNotice.set('Ruta aprobada · Datos sincronizados en Agenda y Balance');
      this.announcement.set('Ruta aprobada en Reservas.');
      return true;
    } finally {
      this.approvingRoute.set(false);
    }
  }

  clearApprovalNotice(): void {
    this.approvalNotice.set(null);
  }

  experienceOf(item: ScheduleItem): Experience | undefined {
    return this.agenda()?.experiences.get(serializeScheduleItemKey(item.key));
  }

  entryOf(id: AgendaEntryId | null): AgendaEntry | undefined {
    return id ? this.agenda()?.entries.find((e) => e.id === id) : undefined;
  }

  setView(view: AgendaView): void {
    this.view.set(view);
  }

  /** Selecciona un día y alinea la semana y el mes que se ven. */
  select(date: LocalDate, openDay = false): void {
    this.selectedDate.set(date);
    this.weekStart.set(startOfWeek(date));
    this.monthCursor.set(startOfMonth(date));
    if (openDay) this.view.set('day');
  }

  goToday(): void {
    const days = this.days();
    this.select(this.hasToday() ? this.today() : (days[0]?.date ?? this.today()), true);
  }

  shiftDay(delta: number): void {
    this.select(addDays(this.selectedDate(), delta));
  }

  shiftWeek(delta: number): void {
    this.weekStart.update((start) => addDays(start, 7 * delta));
  }

  shiftMonth(delta: number): void {
    this.monthCursor.update((cursor) => addMonths(cursor, delta));
  }

  saveEntry(id: AgendaEntryId | null, draft: AgendaEntryDraft): Promise<string | null> {
    return this.run(
      (tripId) =>
        id ? this.updateEntry.execute(tripId, id, draft) : this.addEntry.execute(tripId, draft),
      id ? `Entrada «${draft.title.trim()}» guardada` : `Entrada «${draft.title.trim()}» añadida`,
      false,
    );
  }

  removeEntry(entry: AgendaEntry): Promise<string | null> {
    return this.run(
      (tripId) => this.deleteEntry.execute(tripId, entry.id),
      `Entrada «${entry.title}» eliminada`,
    );
  }

  toggleDone(item: ScheduleItem, done: boolean): Promise<string | null> {
    return this.run(
      (tripId) => this.updateExperience.execute({ tripId, itemKey: item.key, patch: { done } }),
      done ? 'Marcado como hecho' : 'Marcado como pendiente',
    );
  }

  saveExperience(
    item: ScheduleItem,
    patch: ExperiencePatch,
    message = 'Calificación guardada',
  ): Promise<string | null> {
    return this.run(
      (tripId) => this.updateExperience.execute({ tripId, itemKey: item.key, patch }),
      message,
      false,
    );
  }

  setPhoto(item: ScheduleItem, image: Blob): Promise<string | null> {
    return this.run(
      (tripId) => this.setExperiencePhoto.execute({ tripId, itemKey: item.key, image }),
      'Foto guardada',
      false,
    );
  }

  removePhoto(item: ScheduleItem): Promise<string | null> {
    return this.run(
      (tripId) => this.removeExperiencePhoto.execute(tripId, item.key),
      'Foto quitada',
    );
  }

  photo(fileId: FileId): Promise<Blob | null> {
    return this.tripId ? this.getPhoto.execute(this.tripId, fileId) : Promise.resolve(null);
  }

  private async run(
    command: (tripId: TripId) => Promise<Result<unknown, DomainError>>,
    message: string,
    /** `false` si quien llama (un diálogo) enseña el error él mismo. */
    report = true,
  ): Promise<string | null> {
    const tripId = this.tripId;
    if (!tripId) return null;
    const result = await command(tripId);
    if (this.tripId !== tripId) return null;
    if (!result.ok) {
      const text = agendaErrorMessage(result.error);
      if (report) this.error.set(text);
      return text;
    }
    this.error.set(null);
    this.announcement.set(message);
    await this.reload();
    return null;
  }
}
