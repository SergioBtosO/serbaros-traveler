import { Injectable, inject } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import {
  DataPortabilityDbTables,
  type LegacyPayloadRecord,
} from '@/shared/infrastructure/db/data-portability-tables';
import { PendingTripPayloadStore } from '../../application/pending-trip-payload-store';
import {
  PENDING_PAYLOAD_VERSION,
  type PendingTripPayload,
} from '../../domain/pending-trip-payload';

/** Registro de `legacyPayloads` a partir del payload (lo usa el gateway dentro de su transacción). */
export function toPayloadRecord(payload: PendingTripPayload, at: string): LegacyPayloadRecord {
  return {
    tripId: payload.tripId,
    payloadVersion: PENDING_PAYLOAD_VERSION,
    payload: JSON.stringify(payload),
    createdAt: at,
  };
}

/** Payload de un registro; `null` si no es legible o es de otra versión (se trata como ausente). */
export function fromPayloadRecord(record: LegacyPayloadRecord): PendingTripPayload | null {
  if (record.payloadVersion !== PENDING_PAYLOAD_VERSION) return null;
  try {
    const value = JSON.parse(record.payload) as PendingTripPayload;
    return value && value.tripId === record.tripId ? value : null;
  } catch {
    return null;
  }
}

/** Adaptador Dexie de `PendingTripPayloadStore` sobre `legacyPayloads` (B1, opción A). */
@Injectable()
export class DexiePendingTripPayloadStore extends PendingTripPayloadStore {
  private readonly tables = inject(DataPortabilityDbTables);
  private readonly clock = inject(Clock);

  async get(tripId: string): Promise<PendingTripPayload | null> {
    const record = await this.tables.legacyPayloads.get(tripId);
    return record ? fromPayloadRecord(record) : null;
  }

  async list(): Promise<readonly PendingTripPayload[]> {
    const records = await this.tables.legacyPayloads.toArray();
    return records.map(fromPayloadRecord).filter((p): p is PendingTripPayload => p !== null);
  }

  async put(payload: PendingTripPayload): Promise<void> {
    if (await this.tables.legacyPayloads.get(payload.tripId)) {
      throw new Error('El viaje ya tiene payload pendiente');
    }
    await this.tables.legacyPayloads.add(toPayloadRecord(payload, this.clock.now()));
  }
}
