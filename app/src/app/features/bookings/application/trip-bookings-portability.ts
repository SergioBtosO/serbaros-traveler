import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Respaldo y restauración de las reservas de un viaje (ADR-005, adenda S05). Lo usa data-portability
 * (`TripDataGateway`) para exportar lo que ya vive en las tablas de V1 y no volver a consumir el
 * payload legacy al importar: la puerta escrita es la marca de «consumido».
 *
 * El formato es el registro de cada raíz sin `tripId` ni `version`; `data` lo define y valida bookings
 * (mappers de registro, `schema`). `code` (localizador, ADR-007) va aparte para que el export lo pueda
 * quitar sin conocer `data`.
 */
export const PORTABLE_BOOKINGS_SCHEMA = 1;

export interface PortableBookingGateRecord {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface PortableBookingReceiptRef {
  readonly fileId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface PortableBookingItemRecord {
  readonly id: string;
  readonly sourceKey: string | null;
  readonly legacyId: string | null;
  /** Localizador (dato sensible). */
  readonly code: string;
  /** Comprobante opcional adjunto (referencia al almacén de adjuntos, ADR-017). */
  readonly receipt?: PortableBookingReceiptRef | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface PortableTripBookings {
  readonly schema: number;
  readonly gate: PortableBookingGateRecord | null;
  readonly items: readonly PortableBookingItemRecord[];
}

/** Puerta y partidas guardadas del viaje; `null` si no hay ninguna (la feature no tiene datos). */
export abstract class ExportTripBookings {
  abstract execute(tripId: TripId): Promise<PortableTripBookings | null>;
}

export class InvalidPortableBookingsError extends Error {
  override readonly name = 'InvalidPortableBookingsError';
}

export abstract class RestoreTripBookings {
  /**
   * Sin escribir: deja solo los registros legibles (normalizados) y cuenta los descartados. La vista
   * previa y la verificación trabajan con el resultado.
   */
  abstract conform(
    tripId: TripId,
    data: PortableTripBookings,
  ): { readonly data: PortableTripBookings | null; readonly skipped: number };
  /**
   * Escribe la puerta y las partidas con `version: 1` en un viaje sin reservas (dentro de la
   * transacción del llamador). Lanza `InvalidPortableBookingsError` si algún registro no es válido.
   */
  abstract execute(tripId: TripId, data: PortableTripBookings): Promise<void>;
}
