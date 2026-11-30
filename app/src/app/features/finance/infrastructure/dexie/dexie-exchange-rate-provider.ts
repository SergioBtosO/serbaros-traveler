import { Injectable, inject } from '@angular/core';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  TripExchangeRatesRepository,
  type TripExchangeRates,
} from '../../application/finance-ports';
import { tripRateTable } from '../../domain/exchange';
import { toTripExchangeRates, toTripExchangeRatesRecord } from './finance-record-mappers';

/** Adaptador Dexie de `TripExchangeRatesRepository` (tabla `tripExchangeRates`, clave `tripId`). */
@Injectable()
export class DexieTripExchangeRatesRepository extends TripExchangeRatesRepository {
  private readonly tables = inject(FinanceDbTables);

  async get(tripId: TripId): Promise<TripExchangeRates | null> {
    const record = await this.tables.tripExchangeRates.get(tripId);
    return record ? toTripExchangeRates(record) : null;
  }

  async save(rates: TripExchangeRates): Promise<void> {
    const table = this.tables.tripExchangeRates;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(rates.tripId);
      if ((stored?.version ?? 0) !== rates.meta.version - 1) {
        throw new ConcurrencyConflictError('TripExchangeRates', rates.tripId);
      }
      await table.put(toTripExchangeRatesRecord(rates));
    });
  }

  async delete(tripId: TripId): Promise<void> {
    await this.tables.tripExchangeRates.delete(tripId);
  }
}

/**
 * Adaptador real de `ExchangeRateProvider` (D-48): devuelve las tasas propias del viaje desde
 * `tripExchangeRates`, o `LEGACY_2026_11` si el viaje no fijó tasas propias.
 */
@Injectable()
export class DexieExchangeRateProvider extends ExchangeRateProvider {
  private readonly repository = inject(TripExchangeRatesRepository);

  async forTrip(tripId: TripId): Promise<ExchangeRateTable> {
    const own = await this.repository.get(tripId);
    if (!own) return LEGACY_2026_11;
    return tripRateTable(`trip-${own.meta.version}`, own.rates) ?? LEGACY_2026_11;
  }
}
