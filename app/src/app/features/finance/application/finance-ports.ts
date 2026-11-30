import type { Currency } from '@/shared/kernel/domain/currency';
import type { EntityMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TripRates } from '../domain/exchange';
import type { Payment, PaymentId } from '../domain/payment';

/** Integrante visto desde finance: sin PII (ADR-007). `inactive` es la baja (D-16). */
export interface FinanceMember {
  readonly id: MemberId;
  readonly name: string;
  readonly status: 'confirmed' | 'pending' | 'inactive';
  readonly color: string;
}

/** Lo que finance necesita del viaje: integrantes en orden de alta y moneda de presupuesto vigente. */
export interface FinanceTrip {
  readonly tripId: TripId;
  readonly members: readonly FinanceMember[];
  /** Moneda en que se muestran saldos y se registran pagos (legacy `budgetCurrency`, 01 §9.12). */
  readonly displayCurrency: Currency;
}

/** Puerto de salida: el viaje para finance. Adaptador: ACL sobre trips y planning (DR-07). */
export abstract class FinanceTripReader {
  abstract read(tripId: TripId): Promise<FinanceTrip | null>;
}

/**
 * Puerto de salida de la raíz Payment. Adaptador V1: `DexiePaymentRepository` (tabla `payments`).
 * `save` aplica el control optimista (O2) como el resto de raíces.
 */
export abstract class PaymentRepository {
  abstract get(id: PaymentId): Promise<Payment | null>;
  /** Ordenados por fecha y alta. Un registro ilegible se omite sin borrarlo. */
  abstract listByTrip(tripId: TripId): Promise<readonly Payment[]>;
  abstract save(payment: Payment): Promise<void>;
  /** Borrado físico. Idempotente. */
  abstract delete(id: PaymentId): Promise<void>;
}

/** Tasas propias de un viaje (D-48). Sin ellas, el viaje usa `legacy-2026-11`. */
export interface TripExchangeRates {
  readonly tripId: TripId;
  readonly rates: TripRates;
  readonly meta: EntityMetadata;
}

/** Puerto de salida de las tasas del viaje (tabla `tripExchangeRates`). */
export abstract class TripExchangeRatesRepository {
  abstract get(tripId: TripId): Promise<TripExchangeRates | null>;
  abstract save(rates: TripExchangeRates): Promise<void>;
  /** Vuelve a la tabla fija. Idempotente. */
  abstract delete(tripId: TripId): Promise<void>;
}

/** Origen del `MigrationRecord` de los pagos legacy (hexagonal §5.1, B1). */
export const PAYMENTS_MIGRATION_SOURCE = 'localStorage#finance-payments-v1';

/** Consumo de los pagos legacy de un viaje: uno por viaje (idempotente). */
export interface PaymentsMigration {
  readonly id: string;
  readonly tripId: TripId;
  readonly appliedAt: Instant;
  readonly checksum: string;
  readonly counts: Readonly<Record<string, number>>;
  /** Id nuevo → id legacy (`pay_…`). */
  readonly idMap: Readonly<Record<string, string>>;
}

/** Puerto de salida: los `MigrationRecord` de pagos (tabla compartida `migrations`). */
export abstract class PaymentsMigrationLog {
  abstract find(tripId: TripId): Promise<PaymentsMigration | null>;
  abstract record(migration: PaymentsMigration): Promise<void>;
}
