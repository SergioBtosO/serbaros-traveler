import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  commonFundRepositoryContract,
  sampleFund,
} from '../../testing/common-fund-repository.contract';
import { fundUuid, InMemoryCommonFundRepository } from '../../testing/in-memory-fund';
import { DexieCommonFundRepository, toCommonFundRecord } from './dexie-common-fund-repository';

function dexie(factory: IDBFactory, name: string) {
  const db = new TravelerDb(name, { indexedDB: factory, IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: FinanceDbTables, useValue: db },
      { provide: DexieCommonFundRepository, useClass: DexieCommonFundRepository },
    ],
  });
  return { db, funds: injector.get(DexieCommonFundRepository) };
}

let n = 0;

commonFundRepositoryContract('memoria', async () => {
  const funds = new InMemoryCommonFundRepository();
  return { funds, reopen: () => funds };
});

commonFundRepositoryContract('Dexie (fake-indexeddb)', async () => {
  const factory = new IDBFactory();
  const name = `fund-test-${++n}`;
  const { funds } = dexie(factory, name);
  return { funds, reopen: () => dexie(factory, name).funds };
});

describe('DexieCommonFundRepository', () => {
  it('trata como ilegible lo que no cumple el esquema, sin borrarlo ni pisarlo', async () => {
    const { db, funds } = dexie(new IDBFactory(), 'fund-invalid');
    const good = toCommonFundRecord(sampleFund(1));
    const contribution = (good.data['contributions'] as Record<string, unknown>[])[0]!;
    const bad = [
      { ...toCommonFundRecord(sampleFund(2)), schemaVersion: 99 },
      {
        ...toCommonFundRecord(sampleFund(3)),
        data: { ...good.data, contributions: [{ ...contribution, status: 'raro' }] },
      },
      {
        ...toCommonFundRecord(sampleFund(4)),
        data: { ...good.data, contributions: [{ ...contribution, memberId: 'trv_1' }] },
      },
      {
        ...toCommonFundRecord(sampleFund(5)),
        data: {
          ...good.data,
          contributions: [{ ...contribution, amountEur: { amountMinor: 1, currency: 'GBP' } }],
        },
      },
    ];
    await db.commonFunds.bulkPut([good, ...bad]);
    expect(await funds.get(fundUuid(1) as TripId)).toEqual(sampleFund(1));
    for (const k of [2, 3, 4, 5]) expect(await funds.get(fundUuid(k) as TripId)).toBeNull();
    await expect(funds.save(sampleFund(2))).rejects.toThrow();
    expect(await db.commonFunds.count()).toBe(5);
  });
});
