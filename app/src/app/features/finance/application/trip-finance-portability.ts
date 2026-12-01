import type { TripId } from '@/shared/kernel/domain/ids';

/**
 * Respaldo y restauración de las finanzas de un viaje (ADR-005, adenda S06 B2). Lo usa
 * `data-portability` (`TripDataGateway`) para exportar pagos (con referencia del recibo), tasas
 * propias del viaje (D-48), fondo común (aportes, cierre y `legacyImport` D-55) y la marca de pagos
 * legacy consumidos (`MigrationRecord` `localStorage#finance-payments-v1`).
 *
 * El formato es el registro de cada raíz sin `tripId` ni `version`; `data` lo define y valida
 * `finance` (mappers de registro, `schema`). El recibo (`FileRef`) va aparte para que el export lo
 * pueda quitar o incrustar sin conocer `data`: los blobs nunca van aquí (D-27, D-46).
 */
export const PORTABLE_FINANCE_SCHEMA = 1;

export interface PortableFinanceFileRef {
  readonly fileId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface PortablePaymentRecord {
  readonly id: string;
  readonly legacyId: string | null;
  readonly receipt: PortableFinanceFileRef | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface PortableTripExchangeRatesRecord {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface PortableCommonFundRecord {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** `MigrationRecord` de pagos (`localStorage#finance-payments-v1`), checksum sin `<tripId>:`. */
export interface PortablePaymentsMigration {
  readonly id: string;
  readonly appliedAt: string;
  readonly checksum: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly idMap: Readonly<Record<string, string>>;
}

export interface PortableTripFinance {
  readonly schema: number;
  readonly payments: readonly PortablePaymentRecord[];
  readonly exchangeRates: PortableTripExchangeRatesRecord | null;
  readonly commonFund: PortableCommonFundRecord | null;
  readonly paymentsMigration: PortablePaymentsMigration | null;
}

/** Pagos, tasas propias, fondo común y marca de consumo de pagos del viaje; `null` si no hay nada. */
export abstract class ExportTripFinance {
  abstract execute(tripId: TripId): Promise<PortableTripFinance | null>;
}

export class InvalidPortableFinanceError extends Error {
  override readonly name = 'InvalidPortableFinanceError';
}

export abstract class RestoreTripFinance {
  /** Sin escribir: deja solo los registros legibles (normalizados) y cuenta los descartados. */
  abstract conform(
    tripId: TripId,
    data: PortableTripFinance,
  ): { readonly data: PortableTripFinance | null; readonly skipped: number };
  /**
   * Escribe pagos, tasas, fondo común y marca de consumo con `version: 1` en un viaje sin datos de
   * finanzas (dentro de la transacción del llamador). Los recibos deben estar ya en `FileStorage`.
   * Lanza `InvalidPortableFinanceError` si algún registro no es válido.
   */
  abstract execute(tripId: TripId, data: PortableTripFinance): Promise<void>;
}
