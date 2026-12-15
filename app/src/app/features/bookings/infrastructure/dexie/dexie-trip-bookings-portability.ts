import { Injectable, inject } from '@angular/core';
import type {
  BookingGateRecord,
  BookingItemRecord,
} from '@/shared/infrastructure/db/bookings-tables';
import { parseLegacyId, type TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { BookingGateRepository, BookingItemRepository } from '../../application/booking-ports';
import {
  ExportTripBookings,
  InvalidPortableBookingsError,
  PORTABLE_BOOKINGS_SCHEMA,
  RestoreTripBookings,
  type PortableBookingItemRecord,
  type PortableTripBookings,
} from '../../application/trip-bookings-portability';
import type { BookingGate } from '../../domain/booking-gate';
import type { BookingItem } from '../../domain/booking-item';
import {
  BOOKING_RECORD_SCHEMA,
  toBookingGate,
  toBookingGateRecord,
  toBookingItem,
  toBookingItemRecord,
} from './booking-record-mappers';

const portableItem = (item: BookingItem): PortableBookingItemRecord => {
  const record = toBookingItemRecord(item);
  const { code, receipt: _receipt, ...data } = record.data as Record<string, unknown>;
  void _receipt;
  return {
    id: record.id,
    sourceKey: record.sourceKey ?? null,
    legacyId: record.legacyId ?? null,
    code: typeof code === 'string' ? code : '',
    ...(item.receipt ? { receipt: { ...item.receipt } } : {}),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    data,
  };
};

const portableGate = (gate: BookingGate) => {
  const record = toBookingGateRecord(gate);
  return { createdAt: record.createdAt, updatedAt: record.updatedAt, data: record.data };
};

interface Rehydrated {
  readonly gate: BookingGate | null;
  readonly items: readonly BookingItem[];
  readonly skipped: number;
}

/** Valida con los mappers de registro (los mismos que al leer de IndexedDB). */
function rehydrate(tripId: TripId, data: PortableTripBookings): Rehydrated {
  const items = Array.isArray(data.items) ? data.items : [];
  if (data.schema !== PORTABLE_BOOKINGS_SCHEMA) {
    return { gate: null, items: [], skipped: items.length + (data.gate ? 1 : 0) };
  }
  let skipped = 0;
  let gate: BookingGate | null = null;
  if (data.gate) {
    const record: BookingGateRecord = {
      tripId,
      schemaVersion: BOOKING_RECORD_SCHEMA,
      version: 1,
      createdAt: String(data.gate.createdAt ?? '') as Instant,
      updatedAt: String(data.gate.updatedAt ?? '') as Instant,
      data: { ...(data.gate.data ?? {}) },
    };
    gate = toBookingGate(record);
    if (!gate) skipped += 1;
  }
  const seen = new Set<string>();
  const keys = new Set<string>();
  const out: BookingItem[] = [];
  for (const raw of items) {
    const legacyId = raw?.legacyId ? parseLegacyId(String(raw.legacyId)) : null;
    const receiptPatch =
      raw?.receipt !== undefined
        ? raw.receipt
          ? { receipt: raw.receipt }
          : { receipt: null, receiptName: '' }
        : {};
    const record: BookingItemRecord = {
      id: String(raw?.id ?? ''),
      tripId,
      ...(raw?.sourceKey ? { sourceKey: String(raw.sourceKey) } : {}),
      ...(legacyId ? { legacyId } : {}),
      schemaVersion: BOOKING_RECORD_SCHEMA,
      version: 1,
      createdAt: String(raw?.createdAt ?? '') as Instant,
      updatedAt: String(raw?.updatedAt ?? '') as Instant,
      data: {
        ...(raw?.data ?? {}),
        code: typeof raw?.code === 'string' ? raw.code : '',
        ...receiptPatch,
      },
    };
    // Ids y claves de generación únicos dentro del viaje (RN-40: la sincronización no duplica).
    const duplicated = seen.has(record.id) || (!!record.sourceKey && keys.has(record.sourceKey));
    const item = duplicated ? null : toBookingItem(record);
    if (!item) {
      skipped += 1;
      continue;
    }
    seen.add(item.id);
    if (item.sourceKey) keys.add(item.sourceKey);
    out.push(item);
  }
  return { gate, items: out, skipped };
}

/** Adaptador de ExportTripBookings y RestoreTripBookings sobre los repositorios de bookings. */
@Injectable()
export class RepositoryExportTripBookings extends ExportTripBookings {
  private readonly gates = inject(BookingGateRepository);
  private readonly items = inject(BookingItemRepository);

  async execute(tripId: TripId): Promise<PortableTripBookings | null> {
    const [gate, items] = await Promise.all([
      this.gates.get(tripId),
      this.items.listByTrip(tripId),
    ]);
    if (!gate && items.length === 0) return null;
    return {
      schema: PORTABLE_BOOKINGS_SCHEMA,
      gate: gate ? portableGate(gate) : null,
      items: items.map(portableItem),
    };
  }
}

@Injectable()
export class RepositoryRestoreTripBookings extends RestoreTripBookings {
  private readonly gates = inject(BookingGateRepository);
  private readonly items = inject(BookingItemRepository);

  conform(
    tripId: TripId,
    data: PortableTripBookings,
  ): { readonly data: PortableTripBookings | null; readonly skipped: number } {
    const { gate, items, skipped } = rehydrate(tripId, data);
    if (!gate && items.length === 0) return { data: null, skipped };
    return {
      data: {
        schema: PORTABLE_BOOKINGS_SCHEMA,
        gate: gate ? portableGate(gate) : null,
        items: items.map(portableItem),
      },
      skipped,
    };
  }

  async execute(tripId: TripId, data: PortableTripBookings): Promise<void> {
    const { gate, items, skipped } = rehydrate(tripId, data);
    if (skipped > 0) {
      throw new InvalidPortableBookingsError(`${skipped} registros de reservas no válidos`);
    }
    if (gate) await this.gates.save(gate);
    for (const item of items) await this.items.save(item);
  }
}
