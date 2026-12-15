import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { rateBetween } from '../../domain/exchange';
import { createPayment, type PaymentId } from '../../domain/payment';
import {
  PAYMENTS_MIGRATION_SOURCE,
  TripExchangeRatesRepository,
} from '../../application/finance-ports';
import {
  DexieExchangeRateProvider,
  DexieTripExchangeRatesRepository,
} from './dexie-exchange-rate-provider';
import { DexiePaymentRepository } from './dexie-payment-repository';
import { DexiePaymentsMigrationLog } from './dexie-payments-migration-log';

const TRIP_1 = '00000000-0000-4000-8000-000000000101' as TripId;
const PAY_1 = '00000000-0000-4000-8000-000000000401' as PaymentId;
const ANA = '00000000-0000-4000-8000-000000000201' as MemberId;
const LUIS = '00000000-0000-4000-8000-000000000202' as MemberId;
const NOW = '2026-11-30T10:00:00.000Z' as Instant;

let dbCounter = 0;

function openDexie() {
  const db = new TravelerDb(`saldos-contract-${++dbCounter}`, {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const injector = Injector.create({
    providers: [
      { provide: FinanceDbTables, useValue: db },
      { provide: DexiePaymentRepository, useClass: DexiePaymentRepository },
      { provide: TripExchangeRatesRepository, useClass: DexieTripExchangeRatesRepository },
      { provide: DexieExchangeRateProvider, useClass: DexieExchangeRateProvider },
      { provide: DexiePaymentsMigrationLog, useClass: DexiePaymentsMigrationLog },
    ],
  });
  return {
    db,
    payments: injector.get(DexiePaymentRepository),
    ratesRepo: injector.get(TripExchangeRatesRepository),
    rateProvider: injector.get(DexieExchangeRateProvider),
    migrations: injector.get(DexiePaymentsMigrationLog),
  };
}

describe('Adaptadores Dexie de finance-saldos (fake-indexeddb)', () => {
  it('DexiePaymentRepository: guarda, lee, ignora registros corruptos, controla versión y borra', async () => {
    const { db, payments } = openDexie();
    const made = createPayment(
      PAY_1,
      TRIP_1,
      {
        from: LUIS,
        to: ANA,
        amount: { amountMinor: 2500, currency: 'EUR' },
        type: 'full',
        date: '2026-11-30' as LocalDate,
        method: 'Transferencia',
        notes: 'OK',
      },
      rateBetween(LEGACY_2026_11, 'EUR', 'EUR'),
      NOW,
    );
    expect(made.ok).toBe(true);
    if (!made.ok) return;

    await payments.save(made.value);
    expect(await payments.get(PAY_1)).toEqual(made.value);
    expect(await payments.listByTrip(TRIP_1)).toHaveLength(1);

    await expect(payments.save(made.value)).rejects.toBeInstanceOf(ConcurrencyConflictError);

    // Registro ilegible se omite sin borrarlo.
    await db.payments.put({
      id: 'bad-id',
      tripId: TRIP_1,
      schemaVersion: 99,
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
      data: {},
    });
    expect(await payments.listByTrip(TRIP_1)).toHaveLength(1);

    await payments.delete(PAY_1);
    expect(await payments.get(PAY_1)).toBeNull();
    db.close();
  });

  it('DexieExchangeRateProvider: devuelve legacy-2026-11 por defecto, tasas propias y restablece', async () => {
    const { db, ratesRepo, rateProvider } = openDexie();
    expect((await rateProvider.forTrip(TRIP_1)).version).toBe('legacy-2026-11');

    await ratesRepo.save({
      tripId: TRIP_1,
      rates: { USD: '120/100', COP: '5000/1', JPY: '170/1' },
      meta: { createdAt: NOW, updatedAt: NOW, version: 1 },
    });
    const custom = await rateProvider.forTrip(TRIP_1);
    expect(custom.version).toBe('trip-1');
    expect(custom.rates.USD).toEqual({ numerator: 120n, denominator: 100n });
    expect(custom.rates.JPY).toEqual({ numerator: 170n, denominator: 1n });
    expect(custom.rates.GBP).toEqual(LEGACY_2026_11.rates.GBP);

    await ratesRepo.delete(TRIP_1);
    expect((await rateProvider.forTrip(TRIP_1)).version).toBe('legacy-2026-11');
    db.close();
  });

  it('DexiePaymentsMigrationLog: registra y recupera el consumo por viaje', async () => {
    const { db, migrations } = openDexie();
    expect(await migrations.find(TRIP_1)).toBeNull();
    await migrations.record({
      id: 'mig-1',
      tripId: TRIP_1,
      appliedAt: NOW,
      checksum: 'abc',
      counts: { payments: 2 },
      idMap: { a: 'pay_1' },
    });
    const found = await migrations.find(TRIP_1);
    expect(found?.checksum).toBe('abc');
    expect((await db.migrations.get('mig-1'))?.sourceKey).toBe(PAYMENTS_MIGRATION_SOURCE);
    db.close();
  });
});
