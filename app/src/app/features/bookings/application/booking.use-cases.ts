import { freezeParticipants, resolveParticipants } from '../domain/booking-people';
import type { Clock } from '@/shared/kernel/application/clock';
import type { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import type { FileStorage, FileToStore } from '@/shared/kernel/application/file-storage';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import {
  cleanReceiptName,
  RECEIPT_MAX_BYTES,
  sniffReceiptMime,
  type ReceiptAttachment,
} from '@/shared/kernel/application/receipt-validation';
import type { ActivityNote } from '@/shared/kernel/domain/activity';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { FileMimeType, FileRef } from '@/shared/kernel/domain/file-ref';
import type { BookingItemId, FileId, TripId } from '@/shared/kernel/domain/ids';
import { formatAmount } from '@/shared/kernel/domain/money-format';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  addChecklistTask,
  approveGate,
  removeChecklistTask,
  reopenGate,
  setGateCheck,
  toggleChecklistTask,
  type GateCheck,
} from '../domain/booking-gate';
import {
  createBookingItem,
  cycleBookingStatus,
  stampAppliedRate,
  updateBookingItem,
  type BookingItem,
  type BookingItemInput,
} from '../domain/booking-item';
import { syncRouteToBookings, type BookingRoutePlan } from '../domain/route-to-booking-sync';
import { BOOKING_ERRORS } from './booking-errors';
import type { BookingRouteReader, BookingTripContext, BookingTripReader } from './booking-ports';
import type { BookingsWorkspace } from './bookings-workspace';

const STATUS_TEXT = { pending: 'Pendiente', reserved: 'Reservado', paid: 'Pagado' } as const;
const note = (text: string): ActivityNote => ({ category: 'booking', text });

/** Comando SetGateCheck: marca o desmarca un requisito de la puerta (legacy l. 11300). */
export class SetGateCheck {
  constructor(private readonly workspace: BookingsWorkspace) {}

  execute(input: { tripId: TripId; check: GateCheck; value: boolean }) {
    return this.workspace.edit(input.tripId, ({ gate }) =>
      ok({ gate: setGateCheck(gate, input.check, input.value), value: null }),
    );
  }
}

interface RouteContext {
  readonly plan: BookingRoutePlan;
  readonly trip: BookingTripContext;
}

/** Lee la ruta de agenda y la gente del viaje (fuera de la transacción). */
async function routeContext(
  routes: BookingRouteReader,
  trips: BookingTripReader,
  tripId: TripId,
): Promise<Result<RouteContext, DomainError>> {
  const plan = await routes.read(tripId);
  if (!plan) return err(BOOKING_ERRORS.noRoute());
  const trip = await trips.read(tripId, plan.stops);
  if (!trip) return err(BOOKING_ERRORS.tripNotFound());
  return ok({ plan, trip });
}

/**
 * Comando ApproveBookingGate (RN-38/39, **D-42**): aprueba sin exigir 3/3 (la presentación confirma
 * antes indicando qué falta) y, si aún no hay partidas, las genera desde la ruta de agenda (primera
 * aprobación). Devuelve cuántas se añadieron.
 */
export class ApproveBookingGate {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly routes: BookingRouteReader,
    private readonly trips: BookingTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { tripId: TripId }): Promise<Result<number, DomainError>> {
    const context = await routeContext(this.routes, this.trips, input.tripId);
    const trip = context.ok ? context.value.trip : await this.trips.read(input.tripId, []);
    if (!trip) return err(BOOKING_ERRORS.tripNotFound());
    if (!trip.startDate || !trip.endDate) return err(BOOKING_ERRORS.datesRequired());
    const result = await this.workspace.edit(
      input.tripId,
      ({ gate, items }) => {
        const added =
          context.ok && items.length === 0
            ? syncRouteToBookings({
                tripId: input.tripId,
                plan: context.value.plan,
                people: context.value.trip,
                existing: items,
                addMissing: true,
                newId: () => this.ids.next() as BookingItemId,
                at: this.clock.now(),
              }).added
            : [];
        return ok({ gate: approveGate(gate), save: added, value: added.length });
      },
      () => note('Viaje aprobado e iniciada la fase de reservas'),
    );
    return result.ok ? ok(result.value.value) : result;
  }
}

/** Comando ReopenBookingGate («Ver estado de aprobación», RN-46): no borra nada. */
export class ReopenBookingGate {
  constructor(private readonly workspace: BookingsWorkspace) {}

  execute(input: { tripId: TripId }) {
    return this.workspace.edit(input.tripId, ({ gate }) =>
      ok({ gate: reopenGate(gate), value: null }),
    );
  }
}

export type ChecklistCommand =
  | { readonly kind: 'add'; readonly text: string }
  | { readonly kind: 'toggle'; readonly taskId: string }
  | { readonly kind: 'remove'; readonly taskId: string };

/** Comando UpdateChecklist: añadir, marcar o quitar una tarea del checklist del viaje. */
export class UpdateChecklist {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly ids: IdGenerator,
  ) {}

  execute(input: { tripId: TripId; command: ChecklistCommand }) {
    const { command } = input;
    return this.workspace.edit(input.tripId, ({ gate }) => {
      if (command.kind === 'toggle')
        return ok({ gate: toggleChecklistTask(gate, command.taskId), value: null });
      if (command.kind === 'remove')
        return ok({ gate: removeChecklistTask(gate, command.taskId), value: null });
      const added = addChecklistTask(gate, `chk_${this.ids.next()}`, command.text);
      return added.ok ? ok({ gate: added.value, value: null }) : added;
    });
  }
}

/** Resultado de una sincronización: partidas añadidas, recalculadas y obsoletas retiradas (D-45). */
export interface SyncSummary {
  readonly added: number;
  readonly recalculated: number;
  readonly removed: number;
}

/**
 * Comando SyncRouteBookings («Sincronizar ruta», RN-40, D-45): añade las claves que faltan,
 * recalcula las generadas pendientes sin edición manual (incluyendo título, ubicación y notas) y
 * retira las generadas pendientes que quedaron obsoletas (parada borrada, 0 noches o tramo cortado).
 * Con `addMissing: false` solo recalcula y retira obsoletas: lo usa Reservas al abrirse con la puerta
 * aprobada, sin recrear las que el usuario eliminó a mano.
 */
export class SyncRouteBookings {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly routes: BookingRouteReader,
    private readonly trips: BookingTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    tripId: TripId;
    addMissing: boolean;
  }): Promise<Result<SyncSummary, DomainError>> {
    const context = await routeContext(this.routes, this.trips, input.tripId);
    if (!context.ok) return context;
    const current = await this.workspace.read(input.tripId);
    const preview = this.plan(input, current.items, context.value);
    if (!preview.added.length && !preview.recalculated.length && !preview.removed.length) {
      return ok({ added: 0, recalculated: 0, removed: 0 });
    }
    const result = await this.workspace.edit(
      input.tripId,
      ({ items }) => {
        const { added, recalculated, removed } = this.plan(input, items, context.value);
        return ok({
          save: [...recalculated, ...added],
          ...(removed.length ? { remove: removed } : {}),
          value: {
            added: added.length,
            recalculated: recalculated.length,
            removed: removed.length,
          },
        });
      },
      (_, change) => {
        const { added, removed } = change.value;
        if (added && removed) {
          return note(`${added} reservas sincronizadas y ${removed} obsoletas retiradas`);
        }
        if (added) return note(`${added} reservas sincronizadas desde la ruta`);
        if (removed) return note(`${removed} reservas pendientes retiradas al actualizar la ruta`);
        return null;
      },
    );
    return result.ok ? ok(result.value.value) : result;
  }

  private plan(
    input: { tripId: TripId; addMissing: boolean },
    existing: readonly BookingItem[],
    context: RouteContext,
  ) {
    return syncRouteToBookings({
      tripId: input.tripId,
      plan: context.plan,
      people: context.trip,
      existing,
      addMissing: input.addMissing,
      newId: () => this.ids.next() as BookingItemId,
      at: this.clock.now(),
    });
  }
}

/**
 * D-16: un integrante de baja no entra en asignaciones **nuevas**. Se permite conservarlo si ya
 * estaba (historial), pero no ponerlo de pagador ni añadirlo a un reparto.
 */
function checkAssignments(
  input: BookingItemInput,
  before: BookingItem | null,
  shared: readonly string[],
  inactive: ReadonlySet<string>,
): DomainError | null {
  const payer = input.payer.kind === 'member' ? input.payer.memberId : null;
  const beforePayer = before?.payer.kind === 'member' ? before.payer.memberId : null;
  if (payer && inactive.has(payer) && payer !== beforePayer) return BOOKING_ERRORS.payerInactive();
  // Lo guardado y lo que ya se le repartía (un gasto real sin guardados reparte entre todos).
  const already = new Set<string>([...(before?.participants.ids ?? []), ...shared]);
  if (input.participants.ids.some((id) => inactive.has(id) && !already.has(id))) {
    return BOOKING_ERRORS.participantInactive();
  }
  return null;
}

/** Al editar, `expectedVersion` es la que tenía la partida al abrir el formulario, no la última leída. */
export type SaveBookingItemCommand = {
  readonly tripId: TripId;
  readonly item: BookingItemInput;
  readonly receipt?: ReceiptAttachment | null;
  readonly removeReceipt?: boolean;
} & (
  | { readonly itemId: null; readonly expectedVersion?: undefined }
  | { readonly itemId: BookingItemId; readonly expectedVersion: number }
);

/**
 * Comando SaveBookingItem: alta (RN-43, nace con el estado del formulario, «reservado» por defecto) o
 * edición (D-45 marca `manuallyEdited` si cambia coste o reparto de una generada). URL con `SafeUrl`.
 */
export class SaveBookingItem {
  constructor(
    private readonly workspace: BookingsWorkspace,
    private readonly trips: BookingTripReader,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    /** D-48: sin él (tests antiguos), la partida no guarda tasa y finance usa `legacy-2026-11`. */
    private readonly rates: ExchangeRateProvider | null = null,
  ) {}

  async execute(input: SaveBookingItemCommand): Promise<Result<BookingItem, DomainError>> {
    let receiptMime: FileMimeType | null = null;
    if (input.receipt) {
      if (input.receipt.file.size > RECEIPT_MAX_BYTES) return err(BOOKING_ERRORS.receiptTooLarge());
      receiptMime = await sniffReceiptMime(input.receipt.file).catch(() => null);
      if (!receiptMime) return err(BOOKING_ERRORS.receiptType());
    }
    const trip = await this.trips.read(input.tripId, []);
    if (!trip) return err(BOOKING_ERRORS.tripNotFound());
    const table = await tripTable(this.rates, input.tripId);
    const inactive = new Set(trip.members.filter((m) => m.status === 'inactive').map((m) => m.id));
    const receiptFileId = receiptMime ? (this.ids.next() as FileId) : null;
    const receiptRef: FileRef | null =
      receiptFileId && receiptMime && input.receipt
        ? { fileId: receiptFileId, mimeType: receiptMime, sizeBytes: input.receipt.file.size }
        : null;
    const storeFiles: readonly FileToStore[] =
      receiptFileId && receiptMime && input.receipt
        ? [
            {
              fileId: receiptFileId,
              tripId: input.tripId,
              mimeType: receiptMime,
              blob: input.receipt.file,
            },
          ]
        : [];
    const result = await this.workspace.edit(
      input.tripId,
      ({ items }) => {
        const before = input.itemId ? items.find((i) => i.id === input.itemId) : null;
        if (input.itemId && !before) return err(BOOKING_ERRORS.itemNotFound());
        if (before && before.meta.version !== input.expectedVersion) {
          return err(BOOKING_ERRORS.conflict());
        }
        const shared = before ? resolveParticipants(before, { ...trip, presence: new Map() }) : [];
        const invalid = checkAssignments(input.item, before ?? null, shared, inactive);
        if (invalid) return err(invalid);
        const saved = before
          ? updateBookingItem(before, input.item)
          : createBookingItem(
              this.ids.next() as BookingItemId,
              input.tripId,
              input.item,
              this.clock.now(),
            );
        if (!saved.ok) return saved;
        // El formulario ya manda el reparto; solo se completa si llega vacío.
        const frozen = saved.value.participants.ids.length
          ? saved.value
          : freezeParticipants(saved.value, before ?? null, { ...trip, presence: new Map() });
        const stamped = table ? stampAppliedRate(frozen, before ?? null, table) : frozen;
        const withReceipt: BookingItem =
          receiptRef && input.receipt
            ? { ...stamped, receipt: receiptRef, receiptName: cleanReceiptName(input.receipt.name) }
            : input.removeReceipt
              ? { ...stamped, receipt: null, receiptName: '' }
              : stamped;
        const deleteFiles: readonly FileId[] =
          (receiptRef || input.removeReceipt) && before?.receipt ? [before.receipt.fileId] : [];
        return ok({
          save: [withReceipt],
          ...(storeFiles.length ? { storeFiles } : {}),
          ...(deleteFiles.length ? { deleteFiles } : {}),
          value: withReceipt,
        });
      },
      (_, change) => {
        const isIncome = change.value.direction === 'income';
        return note(
          input.itemId
            ? `${isIncome ? 'Ingreso/devolución actualizado' : 'Reserva/gasto actualizado'}: ${change.value.title}`
            : `${isIncome ? 'Nuevo ingreso/devolución' : 'Nueva reserva/gasto'}: ${change.value.title} (${formatAmount(change.value.cost)})`,
        );
      },
    );
    return result.ok ? ok(result.value.value) : result;
  }
}

/** Tabla de tasas del viaje (D-48), leída fuera de la transacción. `null` si no hay proveedor. */
function tripTable(
  rates: ExchangeRateProvider | null,
  tripId: TripId,
): Promise<ExchangeRateTable | null> {
  return rates ? rates.forTrip(tripId) : Promise.resolve(null);
}

/** Comando CycleBookingStatus: pendiente → reservado → pagado → pendiente (legacy l. 9889). */
export class CycleBookingStatus {
  constructor(
    private readonly workspace: BookingsWorkspace,
    /** D-48: al pasar a reservada o pagada, la partida sin tasa toma la del viaje. */
    private readonly rates: ExchangeRateProvider | null = null,
    /** Personas y ruta, para fijar el reparto al pasar a gasto real. */
    private readonly sources: {
      trips: BookingTripReader;
      routes: BookingRouteReader;
    } | null = null,
  ) {}

  async execute(input: {
    tripId: TripId;
    itemId: BookingItemId;
  }): Promise<Result<BookingItem, DomainError>> {
    const table = await tripTable(this.rates, input.tripId);
    const people = await this.readPeople(input.tripId);
    const result = await this.workspace.edit(
      input.tripId,
      ({ items }) => {
        const item = items.find((i) => i.id === input.itemId);
        if (!item) return err(BOOKING_ERRORS.itemNotFound());
        const changed = cycleBookingStatus(item);
        const cycled = people ? freezeParticipants(changed, item, people) : changed;
        const next = table ? stampAppliedRate(cycled, item, table) : cycled;
        return ok({ save: [next], value: next });
      },
      (_, change) =>
        note(`Estado de "${change.value.title}" cambiado a ${STATUS_TEXT[change.value.status]}`),
    );
    return result.ok ? ok(result.value.value) : result;
  }

  private async readPeople(tripId: TripId) {
    if (!this.sources) return null;
    const plan = await this.sources.routes.read(tripId);
    return this.sources.trips.read(tripId, plan?.stops ?? []);
  }
}

/** Comando DeleteBookingItem. La confirmación la pide siempre la presentación (D-21, RN-63). */
export class DeleteBookingItem {
  constructor(private readonly workspace: BookingsWorkspace) {}

  async execute(input: {
    tripId: TripId;
    itemId: BookingItemId;
  }): Promise<Result<string, DomainError>> {
    const result = await this.workspace.edit(
      input.tripId,
      ({ items }) => {
        const item = items.find((i) => i.id === input.itemId);
        if (!item) return err(BOOKING_ERRORS.itemNotFound());
        return ok({
          remove: [item.id],
          ...(item.receipt ? { deleteFiles: [item.receipt.fileId] } : {}),
          value: item.title,
        });
      },
      (_, change) => note(`Reserva eliminada: ${change.value}`),
    );
    return result.ok ? ok(result.value.value) : result;
  }
}

/** Consulta GetBookingReceipt: binario del comprobante adjunto a una partida. */
export class GetBookingReceipt {
  constructor(private readonly files: FileStorage) {}

  /** `tripId` dice dónde vive el archivo: en el dispositivo o en la cuenta (TV2-027). */
  execute(tripId: TripId, fileId: FileId): Promise<Blob | null> {
    void tripId;
    return this.files.get(fileId).catch(() => null);
  }
}
