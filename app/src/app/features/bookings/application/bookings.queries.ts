import type { FileStorage } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { Currency } from '@/shared/kernel/domain/currency';
import { remapExpenseSplit } from '@/shared/kernel/domain/expense-split';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { Instant } from '@/shared/kernel/domain/time';
import type { BookingItemId, FileId, MemberId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import {
  referencesMember,
  type BookingItem,
  type BookingParticipants,
  type BookingPayer,
} from '../domain/booking-item';
import { invalidateRoute } from '../domain/booking-gate';
import { batchInstant, type BookingRoutePlan } from '../domain/route-to-booking-sync';
import { ok } from '@/shared/kernel/domain/result';
import { GetBookingSummariesQuery, type BookingSummary } from './booking-summaries.query';
import type {
  BookingGateRepository,
  BookingItemRepository,
  BookingRouteReader,
  BookingTripContext,
  BookingTripReader,
} from './booking-ports';
import type { BookingsState, BookingsWorkspace } from './bookings-workspace';
import {
  InvalidateRouteApproval,
  type AgendaRouteChange,
} from './invalidate-route-approval.use-case';
import { HasMemberBookingsQuery } from './member-booking-references.query';
import {
  ListScheduleBookingItemsQuery,
  type ScheduleBookingItem,
} from './schedule-booking-items.query';
import { CopyTripBookings, RemoveTripBookings } from './trip-bookings.use-cases';

/** Lo que pinta la fase Reservas. */
export interface BookingsOverview {
  readonly state: BookingsState;
  readonly plan: BookingRoutePlan | null;
  readonly trip: BookingTripContext | null;
  /** Personas del viaje según D-01 (confirmados → registrados → mínimo), para «/ persona». */
  readonly headcount: number;
  /** Moneda del resumen: la del presupuesto del plan (EUR si aún no hay plan). */
  readonly currency: Currency;
}

/** Consulta GetBookingsOverviewQuery: puerta, partidas, ruta de agenda e integrantes (P15–P20). */
export class GetBookingsOverviewQuery {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly routes: BookingRouteReader,
    private readonly trips: BookingTripReader,
  ) {}

  async execute(tripId: TripId): Promise<BookingsOverview> {
    const [state, plan] = await Promise.all([
      this.workspace.read(tripId),
      this.routes.read(tripId),
    ]);
    const trip = await this.trips.read(tripId, plan?.stops ?? []);
    return {
      state,
      plan,
      trip,
      headcount: trip ? headcount(trip) : 1,
      currency: plan?.currency ?? 'EUR',
    };
  }
}

/** D-01 sobre todo el viaje: confirmados → registrados → mínimo. */
export function headcount(trip: BookingTripContext): number {
  const active = trip.members.filter((m) => m.status !== 'inactive');
  const confirmed = active.filter((m) => m.status === 'confirmed').length;
  return confirmed || active.length || Math.max(1, trip.membersMin);
}

/** GetBookingSummariesQuery real: puerta y recuento de partidas (RN-66, D-43). */
export class WorkspaceBookingSummariesQuery extends GetBookingSummariesQuery {
  constructor(private readonly workspace: BookingsWorkspace) {
    super();
  }

  execute(tripIds: readonly TripId[]): Promise<readonly BookingSummary[]> {
    return Promise.all(
      tripIds.map(async (tripId) => {
        const { gate, items } = await this.workspace.read(tripId);
        return {
          tripId,
          approved: gate.approved,
          routeApproved: gate.routeApproved,
          items: items.length,
          pendingItems: items.filter((i) => i.status === 'pending').length,
        };
      }),
    );
  }
}

/** ListScheduleBookingItemsQuery real (agenda): sin código ni importes. */
export class WorkspaceScheduleBookingItemsQuery extends ListScheduleBookingItemsQuery {
  constructor(private readonly workspace: BookingsWorkspace) {
    super();
  }

  async execute(tripId: TripId): Promise<readonly ScheduleBookingItem[]> {
    const { items } = await this.workspace.read(tripId);
    return items.map((item) => ({
      id: item.id,
      category: item.category,
      title: item.title,
      status: item.status,
      location: item.location,
      routeStopRef: item.routeStopRef,
      startDate: item.startDate,
      endDate: item.endDate,
      legacyId: item.legacyId ?? null,
    }));
  }
}

/** HasMemberBookingsQuery real (D-16): pagador o participante guardado de alguna partida. */
export class WorkspaceHasMemberBookingsQuery extends HasMemberBookingsQuery {
  constructor(private readonly workspace: BookingsWorkspace) {
    super();
  }

  async execute(tripId: TripId, memberId: MemberId): Promise<boolean> {
    const { items } = await this.workspace.read(tripId);
    return items.some((item) => referencesMember(item, memberId));
  }
}

/**
 * InvalidateRouteApproval real (RN-24/25, D-43). Corre dentro de la transacción de planning (solo
 * repositorios); si no puede guardar, lanza para que planning tampoco guarde. Sin puerta guardada ni
 * payload legacy no hay nada que invalidar (nace sin `routeApproved`).
 */
export class WorkspaceInvalidateRouteApproval extends InvalidateRouteApproval {
  constructor(private readonly workspace: BookingsWorkspace) {
    super();
  }

  async execute(change: AgendaRouteChange): Promise<void> {
    const state = await this.workspace.read(change.tripId);
    if (!state.gate.routeApproved) return;
    const result = await this.workspace.edit(change.tripId, ({ gate }) =>
      ok({ gate: invalidateRoute(gate), value: null }),
    );
    if (!result.ok) throw new Error(result.error.code);
  }
}

const remapStop = (stop: StopId | null | undefined, stops: ReadonlyMap<StopId, StopId>) =>
  stop ? (stops.get(stop) ?? stop) : null;

/**
 * CopyTripBookings real (C7, DuplicateTrip): puerta y partidas con ids nuevos, paradas remapeadas en
 * `routeStopRef`, `sourceKey` y `source`. Las copias no heredan la traza legacy. `source.routeId` se
 * conserva tal cual: es informativo y el mapa de rutas no llega por el contrato.
 */
export class WorkspaceCopyTripBookings extends CopyTripBookings {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly gates: BookingGateRepository,
    private readonly items: BookingItemRepository,
    private readonly ids: IdGenerator,
    private readonly files: FileStorage | null = null,
  ) {
    super();
  }

  async execute(
    from: TripId,
    to: TripId,
    stops: ReadonlyMap<StopId, StopId>,
    memberIds: ReadonlyMap<MemberId, MemberId>,
    at: Instant,
  ): Promise<ReadonlyMap<BookingItemId, BookingItemId>> {
    const state = await this.workspace.read(from);
    const map = new Map<BookingItemId, BookingItemId>();
    if (!state.stored && !state.fromLegacy && !state.items.length) return map;
    await this.gates.save({ ...state.gate, tripId: to, legacyImport: null, meta: newMetadata(at) });
    const remapKey = (key: string | null) => {
      if (!key) return null;
      let out = key;
      for (const [old, next] of stops) out = out.split(old).join(next);
      return out as BookingItem['sourceKey'];
    };
    const remapPayer = (payer: BookingPayer): BookingPayer =>
      payer.kind === 'member'
        ? { kind: 'member', memberId: memberIds.get(payer.memberId) ?? payer.memberId }
        : payer;
    const remapParticipants = (participants: BookingParticipants): BookingParticipants => ({
      ...participants,
      ids: participants.ids.map((m) => memberIds.get(m) ?? m),
    });
    for (const [index, item] of state.items.entries()) {
      const id = this.ids.next() as BookingItemId;
      map.set(item.id, id);
      const { legacyId, receipt, receiptName, split, ...rest } = item;
      void legacyId; // las copias no heredan la traza legacy
      const copiedReceipt = await this.copyReceipt(to, receipt ?? null, receiptName ?? '');
      const copiedSplit = remapExpenseSplit(split, memberIds);
      await this.items.save({
        ...rest,
        id,
        tripId: to,
        ...copiedReceipt,
        ...(copiedSplit && copiedSplit.kind !== 'equal' ? { split: copiedSplit } : {}),
        payer: remapPayer(item.payer),
        participants: remapParticipants(item.participants),
        routeStopRef: remapStop(item.routeStopRef, stops),
        sourceKey: remapKey(item.sourceKey),
        source: item.source
          ? {
              ...item.source,
              stopRef: remapStop(item.source.stopRef, stops)!,
              ...(item.source.fromStopRef
                ? { fromStopRef: remapStop(item.source.fromStopRef, stops)! }
                : {}),
            }
          : null,
        meta: newMetadata(batchInstant(at, index)),
      });
    }
    return map;
  }

  private async copyReceipt(
    tripId: TripId,
    receipt: FileRef | null,
    receiptName: string,
  ): Promise<{ receipt?: FileRef | null; receiptName?: string }> {
    if (!receipt || !this.files) {
      return receipt === null ? { receipt: null, receiptName: '' } : {};
    }
    const blob = await this.files.get(receipt.fileId).catch(() => null);
    if (!blob) return { receipt: null, receiptName: '' };
    const stored = await this.files
      .put({
        fileId: this.ids.next() as FileId,
        tripId,
        mimeType: receipt.mimeType,
        blob,
      })
      .catch(() => null);
    return stored ? { receipt: stored, receiptName } : { receipt: null, receiptName: '' };
  }
}

/** RemoveTripBookings real (DeleteTrip): borra la puerta y las partidas. Idempotente. */
export class RepositoryRemoveTripBookings extends RemoveTripBookings {
  constructor(
    private readonly gates: BookingGateRepository,
    private readonly items: BookingItemRepository,
  ) {
    super();
  }

  async execute(tripId: TripId): Promise<void> {
    await this.items.deleteByTrip(tripId);
    await this.gates.delete(tripId);
  }
}
