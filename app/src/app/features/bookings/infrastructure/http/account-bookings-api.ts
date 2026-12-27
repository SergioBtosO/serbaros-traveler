import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { BookingItemId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { Instant } from '@/shared/kernel/domain/time';
import type { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { FILE_PROBLEMS, type AccountFiles } from '@/shared/infrastructure/http/account-files';
import {
  RECEIPT_MAX_BYTES,
  receiptNameFor,
  savedWithoutReceipt,
  sniffReceiptMime,
  type ReceiptAttachment,
} from '@/shared/kernel/application/receipt-validation';
import { LastSeen } from '@/shared/infrastructure/http/last-seen';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import { BOOKING_ERRORS } from '../../application/booking-errors';
import type {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from '../../application/booking.use-cases';
import type { CreateBookingExpense } from '../../application/create-booking-expense.use-case';
import { addChecklistTask, type BookingGate } from '../../domain/booking-gate';
import {
  createBookingItem,
  cycleBookingStatus,
  updateBookingItem,
  type BookingItem,
} from '../../domain/booking-item';
import { fromItem, toGate, toItem } from './booking-mapping';

type Input<T extends { execute(...args: never[]): unknown }> = Parameters<T['execute']>[0];

const ERRORS: ErrorContext = {
  conflict: BOOKING_ERRORS.conflict,
  missing: BOOKING_ERRORS.itemNotFound,
  codes: FILE_PROBLEMS,
};
const NOW = '1970-01-01T00:00:00.000Z' as Instant;

/** Reservas, puerta de aprobación y tareas de los viajes de la cuenta. */
export class AccountBookingsApi {
  private readonly gates = new LastSeen<BookingGate>();
  private readonly items = new LastSeen<BookingItem>();

  constructor(
    private readonly api: AccountApi,
    private readonly files: AccountFiles,
  ) {}

  gate(tripId: TripId): Promise<BookingGate> {
    return this.api.query(tripId, () => this.loadGate(tripId));
  }

  /** La ruta de agenda ha cambiado: la puerta también, en el servidor. La siguiente acción la vuelve a leer. */
  async gateChanged(tripId: TripId): Promise<void> {
    this.gates.forget(tripId);
  }

  async list(tripId: TripId): Promise<readonly BookingItem[]> {
    const values = await this.api.query(tripId, () =>
      this.api.readAll('/trips/{tripId}/booking-items', { path: { tripId } }),
    );
    return values.map((value) => this.noteItem(tripId, value));
  }

  // ------------------------------------------------------------ puerta y tareas

  setCheck = ({ tripId, check, value }: Input<SetGateCheck>) =>
    this.editGate(tripId, ({ meta: { version } }) =>
      this.api.change('put', '/trips/{tripId}/booking-gate/checks/{check}', {
        path: { tripId, check },
        version,
        body: { value },
      }),
    );

  reopen = ({ tripId }: Input<ReopenBookingGate>) =>
    this.editGate(tripId, ({ meta: { version } }) =>
      this.api.change('post', '/trips/{tripId}/booking-gate/reopen', { path: { tripId }, version }),
    );

  approve: ApproveBookingGate['execute'] = ({ tripId }) =>
    this.api.command(tripId, ERRORS, async () => {
      const { version } = (await this.seenGate(tripId)).meta;
      const { gate, sync } = await this.api.change('post', '/trips/{tripId}/booking-gate/approve', {
        path: { tripId },
        version,
      });
      this.noteGate(tripId, gate);
      return ok(sync.added);
    });

  updateChecklist = ({
    tripId,
    command,
  }: Input<UpdateChecklist>): ReturnType<UpdateChecklist['execute']> =>
    this.api.command(tripId, ERRORS, async () => {
      const gate = await this.seenGate(tripId);
      const { version } = gate.meta;
      if (command.kind === 'add') {
        const valid = addChecklistTask(gate, 'chk_nueva', command.text);
        if (!valid.ok) return valid;
        const text = valid.value.checklist.at(-1)?.text ?? command.text;
        const { data } = await this.api.create(
          '/trips/{tripId}/booking-gate/checklist',
          1,
          ([id]) => ({ path: { tripId }, version, body: { id: `chk_${id}`, text } }),
        );
        return ok({ gate: this.noteGate(tripId, data), value: null });
      }
      const path = { tripId, taskId: command.taskId };
      const data =
        command.kind === 'remove'
          ? await this.api.change('delete', '/trips/{tripId}/booking-gate/checklist/{taskId}', {
              path,
              version,
            })
          : await this.api.change('put', '/trips/{tripId}/booking-gate/checklist/{taskId}', {
              path,
              version,
              body: { done: !gate.checklist.find((t) => t.id === command.taskId)?.done },
            });
      return ok({ gate: this.noteGate(tripId, data), value: null });
    });

  // ------------------------------------------------------------ partidas

  sync = ({ tripId, addMissing }: Input<SyncRouteBookings>) =>
    this.api.command(tripId, ERRORS, async (): ReturnType<SyncRouteBookings['execute']> =>
      ok(
        await this.api.change('post', '/trips/{tripId}/booking-items/sync-from-route', {
          path: { tripId },
          body: { addMissing },
        }),
      ),
    );

  save = async (input: Input<SaveBookingItem>): Promise<Result<BookingItem, DomainError>> => {
    const { tripId, itemId, item, receipt } = input;
    if (receipt && !itemId) {
      const valid = createBookingItem('nueva' as BookingItemId, tripId, item, NOW);
      if (!valid.ok) return valid;
    }
    return this.withReceipt(tripId, receipt ?? null, input.removeReceipt === true, () =>
      this.saveItem(input),
    );
  };

  /**
   * Primero el archivo, luego la partida y al final el enlace. Así, si no hay espacio o el archivo no vale, no
   * se ha guardado nada todavía.
   */
  private async withReceipt(
    tripId: TripId,
    receipt: ReceiptAttachment | null,
    remove: boolean,
    save: () => Promise<Result<BookingItem, DomainError>>,
  ): Promise<Result<BookingItem, DomainError>> {
    let fileId: string | null = null;
    let receiptName = '';
    if (receipt) {
      if (receipt.file.size > RECEIPT_MAX_BYTES) return err(BOOKING_ERRORS.receiptTooLarge());
      const mime = await sniffReceiptMime(receipt.file).catch(() => null);
      if (!mime) return err(BOOKING_ERRORS.receiptType());
      const sent = await this.files.upload(tripId, 'booking-receipt', receipt.file);
      if (!sent.ok) return sent;
      fileId = sent.value.fileId;
      receiptName = receiptNameFor(receipt.name, sent.value.mimeType);
    }
    const saved = await save();
    if (!saved.ok || !(receipt || (remove && saved.value.receipt))) return saved;
    const linked = await this.setReceipt(saved.value, fileId, receiptName);
    if (receipt) this.files.forget(receipt.file);
    return linked.ok ? linked : err(savedWithoutReceipt());
  }

  private setReceipt(item: BookingItem, fileId: string | null, receiptName: string) {
    const { tripId, id } = item;
    return this.api.command(tripId, ERRORS, async () =>
      ok(
        this.noteItem(
          tripId,
          await this.api.change('put', '/trips/{tripId}/booking-items/{bookingItemId}/receipt', {
            path: { tripId, bookingItemId: id },
            version: item.meta.version,
            body: { fileId, receiptName },
          }),
        ),
      ),
    );
  }

  private saveItem(input: Input<SaveBookingItem>): Promise<Result<BookingItem, DomainError>> {
    const { tripId, itemId, item, expectedVersion } = input;
    if (!itemId) {
      const valid = createBookingItem('nueva' as BookingItemId, tripId, item, NOW);
      if (!valid.ok) return Promise.resolve(valid);
      return this.api.command(tripId, ERRORS, async () => {
        const { data } = await this.api.create('/trips/{tripId}/booking-items', 1, ([id]) => ({
          path: { tripId },
          body: {
            id,
            item: fromItem(valid.value),
            routeStopRef: valid.value.routeStopRef,
            sourceKey: valid.value.sourceKey,
          },
        }));
        return ok(this.noteItem(tripId, data));
      });
    }
    return this.api.command(tripId, ERRORS, async () => {
      const before = await this.seenItem(tripId, itemId);
      // Lo leído después de abrir el formulario puede traer el cambio de otra persona: no se pisa.
      if (before.meta.version !== expectedVersion) return err(BOOKING_ERRORS.conflict());
      const valid = updateBookingItem(before, item);
      if (!valid.ok) return valid;
      const data = await this.api.change('put', '/trips/{tripId}/booking-items/{bookingItemId}', {
        path: { tripId, bookingItemId: itemId },
        version: expectedVersion,
        body: fromItem(valid.value),
      });
      return ok(this.noteItem(tripId, data));
    });
  }

  createExpense: CreateBookingExpense['execute'] = async (command) => {
    const { tripId } = command;
    if (command.amount.amountMinor <= 0) return err(BOOKING_ERRORS.amountNotPositive());
    if (command.participantIds.length === 0) return err(BOOKING_ERRORS.participantsRequired());
    return this.withReceipt(tripId, command.receipt ?? null, false, () =>
      this.recordExpense(command),
    );
  };

  private recordExpense(
    command: Input<CreateBookingExpense>,
  ): Promise<Result<BookingItem, DomainError>> {
    const { tripId } = command;
    return this.api.command(tripId, ERRORS, async () => {
      const { data } = await this.api.create('/trips/{tripId}/expenses', 1, ([id]) => ({
        path: { tripId },
        body: {
          id,
          category: command.category,
          direction: command.direction ?? 'expense',
          title: command.title,
          amount: command.amount,
          payer: command.payer,
          participantIds: command.participantIds,
          split: command.split ?? { kind: 'equal' },
          date: command.date,
          notes: command.notes,
        },
      }));
      return ok(this.noteItem(tripId, data));
    });
  }

  /** Envía el estado final, no «el siguiente»: así repetirlo no avanza dos veces. */
  cycleStatus: CycleBookingStatus['execute'] = ({ tripId, itemId }) =>
    this.api.command(tripId, ERRORS, async () => {
      const item = await this.seenItem(tripId, itemId);
      const data = await this.api.change(
        'put',
        '/trips/{tripId}/booking-items/{bookingItemId}/status',
        {
          path: { tripId, bookingItemId: itemId },
          version: item.meta.version,
          body: { status: cycleBookingStatus(item).status },
        },
      );
      return ok(this.noteItem(tripId, data));
    });

  delete: DeleteBookingItem['execute'] = ({ tripId, itemId }) =>
    this.api.command(tripId, ERRORS, async () => {
      const item = await this.seenItem(tripId, itemId);
      await this.api.change('delete', '/trips/{tripId}/booking-items/{bookingItemId}', {
        path: { tripId, bookingItemId: itemId },
        version: item.meta.version,
      });
      this.items.forget(itemId);
      return ok(item.title);
    });

  // ------------------------------------------------------------ apoyo

  private editGate(
    tripId: TripId,
    send: (gate: BookingGate) => Promise<Schemas['BookingGate']>,
  ): ReturnType<SetGateCheck['execute']> {
    return this.api.command(tripId, ERRORS, async () => {
      const data = await send(await this.seenGate(tripId));
      return ok({ gate: this.noteGate(tripId, data), value: null });
    });
  }

  private async loadGate(tripId: TripId): Promise<BookingGate> {
    return this.noteGate(
      tripId,
      await this.api.read('/trips/{tripId}/booking-gate', { path: { tripId } }),
    );
  }

  private async seenGate(tripId: TripId): Promise<BookingGate> {
    return (await this.gates.require(tripId, () => this.loadGate(tripId))).value;
  }

  private async seenItem(tripId: TripId, bookingItemId: BookingItemId): Promise<BookingItem> {
    const seen = await this.items.require(bookingItemId, async () =>
      this.noteItem(
        tripId,
        await this.api.read('/trips/{tripId}/booking-items/{bookingItemId}', {
          path: { tripId, bookingItemId },
        }),
      ),
    );
    return seen.value;
  }

  private noteGate(tripId: TripId, value: Schemas['BookingGate']): BookingGate {
    return this.gates.note(tripId, value.version, toGate(tripId, value));
  }

  private noteItem(tripId: TripId, value: Schemas['BookingItem']): BookingItem {
    return this.items.note(value.id, value.version, toItem(tripId, value));
  }
}
