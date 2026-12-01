import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { FileId, LegacyId, MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { CommonFundRepository } from '../../application/fund-ports';
import {
  PaymentRepository,
  PaymentsMigrationLog,
  TripExchangeRatesRepository,
} from '../../application/finance-ports';
import {
  ExportTripFinance,
  InvalidPortableFinanceError,
  PORTABLE_FINANCE_SCHEMA,
  RestoreTripFinance,
  type PortableTripFinance,
} from '../../application/trip-finance-portability';
import { contribute, newCommonFund } from '../../domain/common-fund';
import { createContribution, type ContributionId } from '../../domain/contribution';
import { rateBetween } from '../../domain/exchange';
import { createPayment, type PaymentId } from '../../domain/payment';
import { DexieCommonFundRepository } from './dexie-common-fund-repository';
import { DexieTripExchangeRatesRepository } from './dexie-exchange-rate-provider';
import { DexiePaymentRepository } from './dexie-payment-repository';
import { DexiePaymentsMigrationLog } from './dexie-payments-migration-log';
import {
  RepositoryExportTripFinance,
  RepositoryRestoreTripFinance,
} from './dexie-trip-finance-portability';

const TRIP_1 = '00000000-0000-4000-8000-000000000101' as TripId;
const TRIP_2 = '00000000-0000-4000-8000-000000000102' as TripId;
const ANA = '00000000-0000-4000-8000-000000000201' as MemberId;
const LUIS = '00000000-0000-4000-8000-000000000202' as MemberId;
const PAY_1 = '00000000-0000-4000-8000-000000000401' as PaymentId;
const FILE_1 = '00000000-0000-4000-8000-000000000501' as FileId;
const CONTRIB_1 = '00000000-0000-4000-8000-000000000601' as ContributionId;
const CONTRIB_2 = '00000000-0000-4000-8000-000000000602' as ContributionId;
const NOW = '2026-12-01T10:00:00.000Z' as Instant;

let seq = 0;
function setup() {
  const db = new TravelerDb(`finance-port-${++seq}`, {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  const injector = Injector.create({
    providers: [
      { provide: FinanceDbTables, useValue: db },
      { provide: PaymentRepository, useClass: DexiePaymentRepository },
      { provide: TripExchangeRatesRepository, useClass: DexieTripExchangeRatesRepository },
      { provide: CommonFundRepository, useClass: DexieCommonFundRepository },
      { provide: PaymentsMigrationLog, useClass: DexiePaymentsMigrationLog },
      { provide: ExportTripFinance, useClass: RepositoryExportTripFinance },
      { provide: RestoreTripFinance, useClass: RepositoryRestoreTripFinance },
    ],
  });
  return {
    db,
    payments: injector.get(PaymentRepository),
    rates: injector.get(TripExchangeRatesRepository),
    funds: injector.get(CommonFundRepository),
    migrations: injector.get(PaymentsMigrationLog),
    exporter: injector.get(ExportTripFinance),
    restorer: injector.get(RestoreTripFinance),
  };
}

describe('Contratos ExportTripFinance / RestoreTripFinance (Dexie)', () => {
  it('un viaje sin datos de finanzas exporta null', async () => {
    const env = setup();
    try {
      expect(await env.exporter.execute(TRIP_1)).toBeNull();
    } finally {
      await env.db.delete();
    }
  });

  it('export → borrar → restore da los mismos registros con versión 1, recibo, tasas, fondo y marca', async () => {
    const env = setup();
    try {
      const p1 = createPayment(
        PAY_1,
        TRIP_1,
        {
          from: LUIS,
          to: ANA,
          amount: { amountMinor: 5000, currency: 'USD' },
          type: 'partial',
          date: '2026-12-01' as LocalDate,
          method: 'Transferencia',
          notes: 'Adelanto',
        },
        rateBetween(LEGACY_2026_11, 'USD', 'EUR'),
        NOW,
        {
          receipt: { fileId: FILE_1, mimeType: 'application/pdf', sizeBytes: 120 },
          receiptName: 'recibo.pdf',
          legacyId: 'pay_1' as LegacyId,
        },
      );
      if (!p1.ok) throw new Error(p1.error.code);
      await env.payments.save(p1.value);

      await env.rates.save({
        tripId: TRIP_1,
        rates: { USD: '120/100', COP: '5000/1' },
        meta: { createdAt: NOW, updatedAt: NOW, version: 1 },
      });

      const c1 = createContribution({
        id: CONTRIB_1,
        memberId: ANA,
        amount: { amountMinor: 8000, currency: 'EUR' },
        date: '2026-12-01' as LocalDate,
        method: 'Efectivo',
        notes: 'Inicial',
        status: 'paid',
        origin: 'manual',
      });
      const c2 = createContribution({
        id: CONTRIB_2,
        memberId: LUIS,
        amount: { amountMinor: 2000, currency: 'EUR' },
        date: '2026-12-01' as LocalDate,
        method: 'Otro',
        notes: 'Reintegro del déficit',
        status: 'pending',
        origin: 'deficit-share',
      });
      if (!c1.ok || !c2.ok) throw new Error('contrib');
      let fund = newCommonFund(TRIP_1, NOW);
      const r1 = contribute(fund, c1.value);
      if (!r1.ok) throw new Error('c1');
      const r2 = contribute(r1.value, c2.value);
      if (!r2.ok) throw new Error('c2');
      fund = {
        ...r2.value,
        closed: true,
        legacyImport: {
          sourceKey: 'localStorage#finance-fund-v1',
          checksum: 'fnv1a64:1111222233334444',
          contributions: 1,
          at: NOW,
          orphans: { count: 1, amountEur: { amountMinor: 1500, currency: 'EUR' } },
        },
      };
      await env.funds.save(fund);

      await env.migrations.record({
        id: '00000000-0000-4000-8000-000000000701',
        tripId: TRIP_1,
        appliedAt: NOW,
        checksum: 'fnv1a64:aaaabbbbccccdddd',
        counts: { payments: 1 },
        idMap: { [PAY_1]: 'pay_1' },
      });

      const exported = (await env.exporter.execute(TRIP_1))!;
      expect(exported).not.toBeNull();
      expect(exported.schema).toBe(PORTABLE_FINANCE_SCHEMA);
      expect(exported.payments).toHaveLength(1);
      expect(exported.payments[0]!.receipt).toEqual({
        fileId: FILE_1,
        mimeType: 'application/pdf',
        sizeBytes: 120,
      });
      expect(exported.exchangeRates).not.toBeNull();
      expect(exported.commonFund).not.toBeNull();
      expect(exported.paymentsMigration).not.toBeNull();

      await env.payments.delete(PAY_1);
      await env.rates.delete(TRIP_1);
      await env.funds.delete(TRIP_1);
      await env.db.migrations.clear();

      await env.restorer.execute(TRIP_2, exported);

      expect(await env.exporter.execute(TRIP_2)).toEqual(exported);
      const paymentRow = await env.db.payments.get(PAY_1);
      expect(paymentRow?.version).toBe(1);
      const ratesRow = await env.db.tripExchangeRates.get(TRIP_2);
      expect(ratesRow?.version).toBe(1);
      const fundRow = await env.db.commonFunds.get(TRIP_2);
      expect(fundRow?.version).toBe(1);
      expect(await env.migrations.find(TRIP_2)).toMatchObject({
        tripId: TRIP_2,
        checksum: 'fnv1a64:aaaabbbbccccdddd',
      });
    } finally {
      await env.db.delete();
    }
  });

  it('un esquema desconocido o registros no válidos se descartan en conform y lanzan en execute', async () => {
    const env = setup();
    try {
      const future: PortableTripFinance = {
        schema: 99,
        payments: [{ id: PAY_1 } as never],
        exchangeRates: null,
        commonFund: null,
        paymentsMigration: null,
      };
      expect(env.restorer.conform(TRIP_1, future)).toEqual({ data: null, skipped: 1 });
      await expect(env.restorer.execute(TRIP_1, future)).rejects.toBeInstanceOf(
        InvalidPortableFinanceError,
      );

      const badRates: PortableTripFinance = {
        schema: PORTABLE_FINANCE_SCHEMA,
        payments: [],
        exchangeRates: {
          createdAt: NOW,
          updatedAt: NOW,
          data: { rates: { USD: '0/1', COP: '1/1' } },
        },
        commonFund: {
          createdAt: NOW,
          updatedAt: NOW,
          data: {
            closed: false,
            contributions: [],
            legacyImport: { sourceKey: 'otro', checksum: 42 },
          },
        },
        paymentsMigration: {
          id: '',
          appliedAt: 'no-fecha',
          checksum: 'x',
          counts: {},
          idMap: {},
        },
      };
      const conformed = env.restorer.conform(TRIP_1, badRates);
      expect(conformed.data).toBeNull();
      expect(conformed.skipped).toBe(3);
      await expect(env.restorer.execute(TRIP_1, badRates)).rejects.toBeInstanceOf(
        InvalidPortableFinanceError,
      );
      expect(await env.db.tripExchangeRates.count()).toBe(0);
    } finally {
      await env.db.delete();
    }
  });
});
