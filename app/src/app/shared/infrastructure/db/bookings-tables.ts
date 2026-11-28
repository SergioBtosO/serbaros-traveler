import type { Table } from 'dexie';
import type { RootRecordMeta } from './record-meta';

export type { RootRecordMeta };

/**
 * Puerta de aprobación de un viaje (`BookingGate`, raíz simple; clave `tripId`). `data` lleva los tres
 * checks, `approved` y el checklist; su forma la fija el mapper de `features/bookings/infrastructure/dexie`.
 */
export interface BookingGateRecord extends RootRecordMeta {
  readonly tripId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Partida de reserva y gasto (`BookingItem`, raíz simple, C3). Índices: `tripId` (todas las del viaje)
 * y `[tripId+sourceKey]` (sincronización idempotente con la ruta, RN-40). `sourceKey` falta en las altas
 * manuales sin origen. El índice **no es único**: el legacy puede traer dos partidas con la misma clave
 * (un alta manual pre-rellenada y una generada). `data` lleva el resto, incluida la marca de edición
 * manual de D-45.
 */
export interface BookingItemRecord extends RootRecordMeta {
  readonly id: string;
  readonly tripId: string;
  readonly sourceKey?: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Tablas de Dexie accesibles desde `bookings` (DR-13c, m11). */
export abstract class BookingsDbTables {
  abstract readonly bookingGates: Table<BookingGateRecord, string>;
  abstract readonly bookingItems: Table<BookingItemRecord, string>;
}
