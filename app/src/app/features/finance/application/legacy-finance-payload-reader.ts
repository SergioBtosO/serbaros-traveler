import type { TripId } from '@/shared/kernel/domain/ids';

/** Pago tal como lo guardó el legacy (`booking.payments[]`, L10970-10982). */
export interface LegacyPayment {
  readonly id: string;
  readonly fromId: string;
  readonly toId: string;
  readonly amount: number;
  readonly currency: string;
  readonly type: 'full' | 'partial';
  readonly date: string;
  readonly method: string;
  readonly notes: string;
  readonly receiptName: string;
  /** Data URL de imagen o PDF, o `""`: pasa a `FileStorage` al consumirlo (ADR-017, D-27: ≤5 MB). */
  readonly receiptDataUrl: string;
}

/** Aporte al fondo del legacy (`booking.fund.contributions[]`, L11025-11033). Sin estado: es `paid`. */
export interface LegacyContribution {
  readonly id: string;
  readonly memberId: string;
  readonly amount: number;
  readonly currency: string;
  readonly date: string;
  readonly method: string;
  readonly notes: string;
}

/** Grupo personalizado del legacy (`booking.subgroups[]`, L11161-11167). */
export interface LegacySubgroup {
  readonly id: string;
  readonly name: string;
  readonly types: readonly string[];
  readonly memberIds: readonly string[];
}

/**
 * Lo que finance lee del payload legacy pendiente de un viaje (B1): pagos, fondo y subgrupos. Las
 * partidas son de bookings y ya llegan como gastos por `ExpenseSource`. `idMap` es `id nuevo → id
 * legacy` (ADR-019), para traducir integrantes.
 *
 * Los subgrupos son `Trip.groups` (Trip Management): la migración los deja en el payload
 * (`portable-trip-mapper`, `groups: []`). Finance solo los **lee** para Balance → Grupos; pasarlos a
 * `Trip.groups` es un cambio de trips que se coordina aparte (S06-arranque.md §4).
 */
export interface LegacyFinancePayload {
  readonly tripId: TripId;
  readonly payments: readonly LegacyPayment[];
  readonly fund: {
    readonly closed: boolean;
    readonly contributions: readonly LegacyContribution[];
  };
  readonly subgroups: readonly LegacySubgroup[];
  readonly idMap: Readonly<Record<string, string>>;
}

/**
 * Puerto de salida: lectura del payload legacy de finanzas (B1). Adaptador: ACL sobre
 * `GetPendingTripPayloadQuery` de data-portability. Consumirlo (convertir a `Payment` y `CommonFund`
 * con su propio `MigrationRecord`, `sourceKey: 'localStorage#finance-v1'`, sin borrar ni reescribir el
 * payload) es de la fase 2.
 */
export abstract class LegacyFinancePayloadReader {
  abstract read(tripId: TripId): Promise<LegacyFinancePayload | null>;
}
