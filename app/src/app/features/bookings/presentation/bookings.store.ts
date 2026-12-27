import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import {
  isSavedWithoutReceipt,
  type ReceiptAttachment,
} from '@/shared/kernel/application/receipt-validation';
import type { FileId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Result } from '@/shared/kernel/domain/result';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  GetBookingReceipt,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
  type ChecklistCommand,
  type SyncSummary,
} from '../application/booking.use-cases';
import { GetBookingsOverviewQuery, type BookingsOverview } from '../application/bookings.queries';
import { missingChecks, type GateCheck } from '../domain/booking-gate';
import type { BookingItem, BookingItemInput } from '../domain/booking-item';
import { resolveParticipants } from '../domain/booking-people';
import { bookingStats } from '../domain/booking-progress';
import { groupByDestination, ungroupedItems } from '../domain/by-destination';
import { countMissingRouteBookings } from '../domain/route-to-booking-sync';
import { bookingErrorMessage, STATUS_LABELS } from './booking-labels';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

type LoadState = 'loading' | 'ready' | 'missing' | 'error';

/**
 * Estado de la fase Reservas (TV1-031/032, P15–P20) con Signals. Solo invoca casos de uso. Los cambios
 * se encadenan para que dos clics seguidos no choquen al guardar (O2). Al abrir con la puerta aprobada
 * aplica el recálculo de D-45 (sin añadir partidas).
 */
@Injectable()
export class BookingsStore {
  private readonly overviewQuery = inject(GetBookingsOverviewQuery);
  private readonly setCheck = inject(SetGateCheck);
  private readonly approveGate = inject(ApproveBookingGate);
  private readonly reopenGate = inject(ReopenBookingGate);
  private readonly checklist = inject(UpdateChecklist);
  private readonly syncRoute = inject(SyncRouteBookings);
  private readonly permissions = inject(TripPermissions);
  private readonly saveItem = inject(SaveBookingItem);
  private readonly cycleStatus = inject(CycleBookingStatus);
  private readonly deleteItem = inject(DeleteBookingItem);
  private readonly getReceipt = inject(GetBookingReceipt, { optional: true });

  private tripId: TripId | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private readonly view = signal<BookingsOverview | null>(null);
  readonly state = signal<LoadState>('loading');
  readonly announcement = signal('');
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly gate = computed(() => this.view()?.state.gate ?? null);
  readonly approved = computed(() => this.gate()?.approved ?? false);
  readonly missing = computed(() => {
    const gate = this.gate();
    return gate ? missingChecks(gate) : [];
  });
  readonly items = computed(() => this.sorted(this.view()?.state.items ?? []));
  readonly plan = computed(() => this.view()?.plan ?? null);
  readonly stops = computed(() => this.plan()?.stops ?? []);
  readonly members = computed(() => this.view()?.trip?.members ?? []);
  readonly hasDates = computed(() =>
    Boolean(this.view()?.trip?.startDate && this.view()?.trip?.endDate),
  );
  readonly assignable = computed(() => this.members().filter((m) => m.status !== 'inactive'));
  readonly currency = computed(() => this.view()?.currency ?? 'EUR');
  readonly headcount = computed(() => this.view()?.headcount ?? 1);
  readonly stats = computed(() => bookingStats(this.items(), this.currency(), this.headcount()));
  readonly destinations = computed(() => groupByDestination(this.stops(), this.items()));
  readonly ungroupedDestinations = computed(() =>
    ungroupedItems(this.destinations(), this.items()),
  );
  readonly confirmedCount = computed(
    () => this.members().filter((m) => m.status === 'confirmed').length,
  );
  /** Estimación por persona de la ruta (alojamiento + comida + tramos), en la moneda del resumen. */
  readonly estimatePerPerson = computed<Money>(() => ({
    currency: this.currency(),
    amountMinor: this.stops().reduce(
      (acc, s) =>
        acc +
        s.lodgingPerPerson.amountMinor +
        s.foodPerPerson.amountMinor +
        (s.legPerPerson?.amountMinor ?? 0),
      0,
    ),
  }));
  readonly legs = computed(
    () => this.stops().filter((s, i) => i > 0 && s.connectedFromPrev).length,
  );
  readonly nights = computed(() => this.stops().reduce((acc, s) => acc + s.nights, 0));
  readonly missingSyncCount = computed(() => {
    const view = this.view();
    if (!view?.plan || !view.trip) return 0;
    return countMissingRouteBookings(view.plan, view.trip, view.state.items);
  });

  async open(tripId: TripId): Promise<void> {
    this.tripId = tripId;
    this.state.set('loading');
    this.error.set(null);
    try {
      let view = await this.overviewQuery.execute(tripId);
      if (this.tripId !== tripId) return;
      if (!view.trip) {
        this.state.set('missing');
        return;
      }
      // Quien solo lee no sincroniza: la API lo rechazaría en cada visita.
      const editable = this.permissions.canIn(tripId, 'bookings.edit');
      if (view.state.gate.approved && view.plan && editable) {
        // D-45: recalcula pendientes sin editar (personas, noches, título, transporte) y retira
        // las generadas pendientes cuya parada ya no está o pasó a 0 noches.
        const synced = await this.syncRoute.execute({ tripId, addMissing: false });
        if (synced.ok && (synced.value.recalculated || synced.value.removed)) {
          view = await this.overviewQuery.execute(tripId);
          this.announcement.set(formatAutoSyncAnnouncement(synced.value));
        }
      }
      if (this.tripId !== tripId) return;
      this.view.set(view);
      this.state.set('ready');
    } catch {
      if (this.tripId === tripId) this.state.set('error');
    }
  }

  memberName(id: string): string {
    return this.members().find((m) => m.id === id)?.name ?? 'Un integrante';
  }

  /** Personas del reparto, con ParticipantResolver (manual > presencia > guardados > todos). */
  participantsOf(item: BookingItem): readonly string[] {
    const trip = this.view()?.trip;
    return trip ? resolveParticipants(item, trip) : item.participants.ids;
  }

  payerName(item: BookingItem): string {
    if (item.payer.kind === 'fund') return 'Fondo común';
    if (item.payer.kind === 'none') return 'Sin pagador';
    return this.memberName(item.payer.memberId);
  }

  toggleCheck(check: GateCheck): Promise<string | null> {
    const value = !this.gate()?.[check];
    return this.run(
      (tripId) => this.setCheck.execute({ tripId, check, value }),
      () => '',
    );
  }

  approve(): Promise<string | null> {
    let added = 0;
    return this.run(
      (tripId) =>
        this.approveGate.execute({ tripId }).then((r) => {
          if (r.ok) added = r.value;
          return r;
        }),
      () =>
        added
          ? `Viaje aprobado: ya puedes empezar a reservar. ${added} reservas generadas desde la ruta`
          : 'Viaje aprobado: ya puedes empezar a reservar',
    );
  }

  reopen(): Promise<string | null> {
    return this.run(
      (tripId) => this.reopenGate.execute({ tripId }),
      () => 'Estado de aprobación abierto: las reservas se conservan',
    );
  }

  updateChecklist(command: ChecklistCommand): Promise<string | null> {
    return this.run(
      (tripId) => this.checklist.execute({ tripId, command }),
      () => '',
    );
  }

  sync(): Promise<string | null> {
    let summary: SyncSummary = { added: 0, recalculated: 0, removed: 0 };
    return this.run(
      (tripId) =>
        this.syncRoute.execute({ tripId, addMissing: true }).then((r) => {
          if (r.ok) summary = r.value;
          return r;
        }),
      () => formatManualSyncAnnouncement(summary),
    );
  }

  /** `editing`: la partida tal como la enseñaba el formulario. */
  save(
    editing: BookingItem | null,
    item: BookingItemInput,
    options?: { readonly receipt?: ReceiptAttachment | null; readonly removeReceipt?: boolean },
  ): Promise<string | null> {
    return this.run(
      (tripId) =>
        this.saveItem.execute({
          tripId,
          item,
          ...options,
          ...(editing
            ? { itemId: editing.id, expectedVersion: editing.meta.version }
            : { itemId: null }),
        }),
      () => (editing ? 'Reserva actualizada' : 'Reserva añadida'),
    );
  }

  loadReceiptBlob(fileId: FileId): Promise<Blob | null> {
    return this.getReceipt && this.tripId
      ? this.getReceipt.execute(this.tripId, fileId)
      : Promise.resolve(null);
  }

  cycle(item: BookingItem): Promise<string | null> {
    return this.run(
      (tripId) => this.cycleStatus.execute({ tripId, itemId: item.id }),
      (next) => `«${item.title}»: ${STATUS_LABELS[(next as BookingItem).status]}`,
    );
  }

  remove(item: BookingItem): Promise<string | null> {
    return this.run(
      (tripId) => this.deleteItem.execute({ tripId, itemId: item.id }),
      () => 'Reserva eliminada',
    );
  }

  /** Orden: posición de su parada en la ruta y, dentro, orden de alta (las sin parada al final). */
  private sorted(items: readonly BookingItem[]): readonly BookingItem[] {
    const position = new Map<StopId, number>(this.stops().map((s, i) => [s.id, i]));
    const rank = (i: BookingItem) =>
      i.routeStopRef !== null ? (position.get(i.routeStopRef) ?? Infinity) : Infinity;
    return [...items].sort((a, b) => rank(a) - rank(b));
  }

  /** Encadena el comando, recarga y anuncia, o devuelve el error traducido. */
  private run<T>(
    command: (tripId: TripId) => Promise<Result<T, DomainError>>,
    announce: (value: T) => string,
  ): Promise<string | null> {
    const next = this.queue.then(async () => {
      const tripId = this.tripId;
      if (!tripId) return null;
      this.busy.set(true);
      try {
        const result = await command(tripId);
        if (this.tripId !== tripId) return null;
        if (!result.ok) {
          const message = bookingErrorMessage(result.error);
          this.error.set(message);
          if (isSavedWithoutReceipt(result.error)) {
            await this.reload(tripId);
            return null;
          }
          if (
            result.error.code === 'BOOKINGS_CHANGED_ELSEWHERE' ||
            result.error.code === 'BOOKING_ITEM_NOT_FOUND'
          ) {
            await this.reload(tripId);
          }
          return message;
        }
        this.error.set(null);
        await this.reload(tripId);
        const text = announce(result.value);
        if (text) this.announcement.set(text);
        return null;
      } finally {
        this.busy.set(false);
      }
    });
    this.queue = next.catch(() => undefined);
    return next.catch(() => {
      const message = 'No se pudo completar la acción.';
      this.error.set(message);
      return message;
    });
  }

  private async reload(tripId: TripId): Promise<void> {
    const view = await this.overviewQuery.execute(tripId);
    if (this.tripId === tripId) this.view.set(view);
  }
}

function formatAutoSyncAnnouncement(summary: SyncSummary): string {
  const parts: string[] = [];
  if (summary.recalculated) {
    parts.push(
      `${summary.recalculated} reservas pendientes recalculadas con la ruta y confirmados actuales`,
    );
  }
  if (summary.removed) {
    parts.push(`${summary.removed} pendientes obsoletas retiradas`);
  }
  return parts.join(' · ');
}

function formatManualSyncAnnouncement(summary: SyncSummary): string {
  if (!summary.added && !summary.recalculated && !summary.removed) {
    return 'Todas las paradas y tramos ya están en Reservas';
  }
  if (summary.added && !summary.recalculated && !summary.removed) {
    return `${summary.added} reservas sincronizadas desde la ruta`;
  }
  const parts: string[] = [];
  if (summary.added) parts.push(`${summary.added} añadidas`);
  if (summary.recalculated) parts.push(`${summary.recalculated} actualizadas`);
  if (summary.removed) parts.push(`${summary.removed} retiradas`);
  return `Ruta sincronizada: ${parts.join(', ')}`;
}
