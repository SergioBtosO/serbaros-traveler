import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { newMetadata, touch } from '@/shared/kernel/domain/entity-metadata';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import type { CommonFundRepository } from '../application/fund-ports';
import type { CommonFund } from '../domain/common-fund';
import { createContribution, type ContributionId } from '../domain/contribution';
import { fundUuid } from './in-memory-fund';

export interface CommonFundRepositoryFixture {
  readonly funds: CommonFundRepository;
  /** Otra instancia sobre el mismo almacén (persistencia real). */
  readonly reopen: () => CommonFundRepository;
}

const at = '2026-11-30T10:00:00.000Z' as Instant;

/** Fondo de ejemplo con un aporte en USD pendiente (D-48, D-51) y la traza legacy. */
export function sampleFund(n = 1): CommonFund {
  const made = createContribution({
    id: fundUuid(900 + n) as ContributionId,
    memberId: fundUuid(101) as MemberId,
    amount: { amountMinor: 10800, currency: 'USD' },
    date: '2026-11-30' as LocalDate,
    method: 'Bizum / Nequi',
    notes: 'Cuota',
    status: 'pending',
    origin: 'deficit-share',
    legacyId: 'fc_1',
  });
  if (!made.ok) throw new Error(made.error.code);
  return {
    tripId: fundUuid(n) as TripId,
    closed: true,
    contributions: [made.value],
    legacyImport: {
      sourceKey: 'localStorage#finance-fund-v1',
      checksum: 'fnv1a64:0000000000000000',
      contributions: 1,
      at,
    },
    meta: newMetadata(at),
  };
}

/** Test de contrato de CommonFundRepository: memoria y Dexie. */
export function commonFundRepositoryContract(
  name: string,
  create: () => Promise<CommonFundRepositoryFixture>,
): void {
  describe(`CommonFundRepository (${name})`, () => {
    it('guarda y lee el fondo con sus aportes tal cual, también tras reabrir', async () => {
      const { funds, reopen } = await create();
      const fund = sampleFund();
      await funds.save(fund);
      expect(await funds.get(fund.tripId)).toEqual(fund);
      expect(await reopen().get(fund.tripId)).toEqual(fund);
    });

    it('devuelve null si el viaje no tiene fondo', async () => {
      const { funds } = await create();
      expect(await funds.get(fundUuid(77) as TripId)).toBeNull();
    });

    it('control optimista (O2): solo acepta la versión siguiente a la guardada', async () => {
      const { funds } = await create();
      const fund = sampleFund();
      await funds.save(fund);
      await expect(funds.save(fund)).rejects.toBeInstanceOf(ConcurrencyConflictError);
      const next = { ...fund, closed: false, meta: touch(fund.meta, at) };
      await funds.save(next);
      expect((await funds.get(fund.tripId))?.closed).toBe(false);
      await expect(
        funds.save({ ...fund, meta: { ...fund.meta, version: 5 } }),
      ).rejects.toBeInstanceOf(ConcurrencyConflictError);
    });

    it('borra el fondo de un viaje sin tocar los demás, y borrar dos veces no falla', async () => {
      const { funds } = await create();
      await funds.save(sampleFund(1));
      await funds.save(sampleFund(2));
      await funds.delete(fundUuid(1) as TripId);
      await funds.delete(fundUuid(1) as TripId);
      expect(await funds.get(fundUuid(1) as TripId)).toBeNull();
      expect(await funds.get(fundUuid(2) as TripId)).not.toBeNull();
    });
  });
}
