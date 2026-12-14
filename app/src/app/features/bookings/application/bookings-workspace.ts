import { ActivityLog, NoActivityLog } from '@/shared/kernel/application/activity-log';
import type { Clock } from '@/shared/kernel/application/clock';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { FileStorage, FileToStore } from '@/shared/kernel/application/file-storage';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { ActivityNote } from '@/shared/kernel/domain/activity';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { BookingItemId, FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { newBookingGate, type BookingGate } from '../domain/booking-gate';
import type { BookingItem } from '../domain/booking-item';
import { BOOKING_ERRORS, bookingReceiptFileError } from './booking-errors';
import type { BookingGateRepository, BookingItemRepository } from './booking-ports';
import { importLegacyBookings } from './legacy-booking-import';
import type { LegacyBookingPayloadReader } from './legacy-booking-payload-reader';

/** Reservas de un viaje tal como se leen. */
export interface BookingsState {
  readonly gate: BookingGate;
  readonly items: readonly BookingItem[];
  /** `false` si la puerta aún no está guardada (viaje nuevo o payload legacy sin consumir). */
  readonly stored: boolean;
  /** La puerta y las partidas salen del payload legacy (B1), todavía sin consumir. */
  readonly fromLegacy: boolean;
}

/** Lo que devuelve un cambio: la puerta nueva (si cambia), las partidas a guardar y a borrar. */
export interface BookingsChange<T> {
  readonly gate?: BookingGate;
  readonly save?: readonly BookingItem[];
  readonly remove?: readonly BookingItemId[];
  /** Comprobantes a escribir en `FileStorage` dentro de la misma transacción. */
  readonly storeFiles?: readonly FileToStore[];
  /** Comprobantes huérfanos a eliminar de `FileStorage` tras guardar o borrar la partida. */
  readonly deleteFiles?: readonly FileId[];
  readonly value: T;
}

export type DescribeBookingsChange<T> = (
  before: BookingsState,
  change: BookingsChange<T>,
) => ActivityNote | null;

/**
 * Servicio de aplicación de Reservas (como `PlanEditor`). Lee la puerta y las partidas; si el viaje
 * aún no tiene puerta y trae payload legacy, lo convierte al vuelo (solo lectura). El primer comando lo
 * **consume**: guarda la puerta (con su traza `legacyImport`) y las partidas en la misma transacción
 * que el cambio, sin tocar `legacyPayloads` (ADR-005, B1). Control optimista (O2): nunca pisa.
 */
export class BookingsWorkspace {
  constructor(
    private readonly gates: BookingGateRepository,
    private readonly items: BookingItemRepository,
    private readonly legacy: LegacyBookingPayloadReader,
    private readonly tx: TransactionRunner,
    private readonly clock: Clock,
    private readonly activity: ActivityLog = new NoActivityLog(),
    private readonly files: FileStorage | null = null,
  ) {}

  async read(tripId: TripId): Promise<BookingsState> {
    const [gate, items] = await Promise.all([
      this.gates.get(tripId),
      this.items.listByTrip(tripId),
    ]);
    if (gate) return { gate, items, stored: true, fromLegacy: false };
    const payload = await this.legacy.read(tripId).catch(() => null);
    if (payload) {
      const imported = importLegacyBookings(payload, this.clock.now(), 'EUR');
      const known = new Set(items.map((i) => i.id));
      return {
        gate: imported.gate,
        items: [...imported.items.filter((i) => !known.has(i.id)), ...items],
        stored: false,
        fromLegacy: true,
      };
    }
    return {
      gate: newBookingGate(tripId, this.clock.now()),
      items,
      stored: false,
      fromLegacy: false,
    };
  }

  async edit<T>(
    tripId: TripId,
    change: (state: BookingsState) => Result<BookingsChange<T>, DomainError>,
    describe?: DescribeBookingsChange<T>,
  ): Promise<Result<BookingsChange<T>, DomainError>> {
    let before: BookingsState | null = null;
    let fileStage = false;
    let outcome: Result<BookingsChange<T>, DomainError>;
    try {
      outcome = await this.tx.run(async () => {
        const state = await this.read(tripId);
        before = state;
        const changed = change(state);
        if (!changed.ok) return changed;
        const now = this.clock.now();
        if (!state.stored) {
          await this.gates.save(state.gate);
          if (state.fromLegacy) for (const item of state.items) await this.items.save(item);
        }
        const nextGate = changed.value.gate;
        if (nextGate && nextGate !== state.gate) {
          await this.gates.save({ ...nextGate, meta: touch(state.gate.meta, now) });
        }
        if ((changed.value.storeFiles?.length ?? 0) > 0) {
          if (!this.files) return err(BOOKING_ERRORS.receiptNotStored());
          fileStage = true;
          for (const file of changed.value.storeFiles!) {
            await this.files.put(file);
          }
          fileStage = false;
        }
        const byId = new Map(state.items.map((i) => [i.id, i]));
        for (const item of changed.value.save ?? []) {
          const stored = byId.get(item.id);
          await this.items.save(stored ? { ...item, meta: touch(stored.meta, now) } : item);
        }
        for (const id of changed.value.remove ?? []) await this.items.delete(id);
        if ((changed.value.deleteFiles?.length ?? 0) > 0 && this.files) {
          for (const fileId of changed.value.deleteFiles!) {
            await this.files.delete(fileId);
          }
        }
        return changed;
      });
    } catch (cause) {
      const fileError = fileStage ? bookingReceiptFileError(cause) : null;
      if (fileError) return err(fileError);
      return err(
        cause instanceof ConcurrencyConflictError
          ? BOOKING_ERRORS.conflict()
          : BOOKING_ERRORS.notPersisted(cause),
      );
    }
    if (outcome.ok && before && describe) {
      const note = describe(before, outcome.value);
      if (note) {
        try {
          await this.activity.record(tripId, note);
        } catch {
          // Bitácora no disponible: el cambio ya está guardado.
        }
      }
    }
    return outcome.ok ? ok(outcome.value) : outcome;
  }
}
