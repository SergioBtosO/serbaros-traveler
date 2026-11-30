import type { Table } from 'dexie';
import type { MigrationRecord } from './data-portability-tables';
import type { RootRecordMeta } from './record-meta';

export type { MigrationRecord, RootRecordMeta };

/**
 * Pago entre integrantes (`Payment`, raíz simple, RN-60). Total o parcial es un campo (`data.type`), no
 * otra tabla. Índice `tripId`: los pagos de un viaje. `data` lleva `from`, `to`, importe con su moneda y
 * la tasa con que se convirtió (D-48), fecha, método, notas y el `FileRef` del recibo (ADR-017); su forma
 * la fija el mapper de `features/finance/infrastructure/dexie`. Pueden apuntar a integrantes de baja
 * (D-16).
 */
export interface PaymentRecord extends RootRecordMeta {
  readonly id: string;
  readonly tripId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Fondo común de un viaje (`CommonFund`, agregado; clave `tripId`, domain-model §1). Los aportes
 * (`Contribution[]`, incluidos los pendientes de D-51) van **dentro** del registro: el cierre, el
 * sobrante y el déficit (D-04, D-15) tienen que ver un conjunto coherente en una sola escritura.
 */
export interface CommonFundRecord extends RootRecordMeta {
  readonly tripId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Tasas propias de un viaje (D-48). Sin fila, el viaje usa la tabla fija `legacy-2026-11` (ADR-018).
 * `data` lleva la versión y las tasas como fracción exacta (texto, porque `bigint` no se serializa).
 */
export interface TripExchangeRatesRecord extends RootRecordMeta {
  readonly tripId: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Tablas de Dexie accesibles desde `finance` (DR-13c, m11). Los gastos no están aquí: son
 * `bookingItems` (C3). `migrations` es compartida: finance solo escribe y lee su `MigrationRecord`
 * (`sourceKey: 'localStorage#finance-payments-v1'`, B1).
 */
export abstract class FinanceDbTables {
  abstract readonly payments: Table<PaymentRecord, string>;
  abstract readonly commonFunds: Table<CommonFundRecord, string>;
  abstract readonly tripExchangeRates: Table<TripExchangeRatesRecord, string>;
  abstract readonly migrations: Table<MigrationRecord, string>;
}
