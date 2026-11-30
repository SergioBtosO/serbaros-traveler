import { Injectable, inject } from '@angular/core';
import {
  FinanceDbTables,
  type CommonFundRecord,
} from '@/shared/infrastructure/db/finance-tables';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { isCurrency } from '@/shared/kernel/domain/currency';
import { isUuid } from '@/shared/kernel/domain/id';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { parseInstant, parseLocalDate } from '@/shared/kernel/domain/time';
import { CommonFundRepository } from '../../application/fund-ports';
import type { CommonFund, FundLegacyImport } from '../../domain/common-fund';
import {
  CONTRIBUTION_ORIGINS,
  type Contribution,
  type ContributionId,
} from '../../domain/contribution';
import { CONTRIBUTION_STATUSES } from '../../domain/finance-vocabulary';

/** Versión del formato de `data`. Subirla exige un `upgrade` en TravelerDb y su test. */
export const COMMON_FUND_RECORD_SCHEMA = 1;

type FundData = Omit<CommonFund, 'tripId' | 'meta'>;

export function toCommonFundRecord(fund: CommonFund): CommonFundRecord {
  const { tripId, meta, ...data } = fund;
  return {
    tripId,
    schemaVersion: COMMON_FUND_RECORD_SCHEMA,
    version: meta.version,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    data: structuredClone(data) as unknown as Readonly<Record<string, unknown>>,
  };
}

const isMoney = (m: unknown): boolean => {
  const v = m as { amountMinor?: unknown; currency?: unknown } | null;
  return !!v && Number.isSafeInteger(v.amountMinor) && isCurrency(v.currency);
};

function isContribution(raw: unknown): raw is Contribution {
  const c = raw as Partial<Contribution> | null;
  return (
    !!c &&
    typeof c.id === 'string' &&
    isUuid(c.id) &&
    typeof c.memberId === 'string' &&
    isUuid(c.memberId) &&
    isMoney(c.amount) &&
    isMoney(c.amountEur) &&
    c.amountEur!.currency === 'EUR' &&
    typeof c.appliedRate?.rate === 'string' &&
    parseLocalDate(String(c.date ?? '')) !== null &&
    typeof c.method === 'string' &&
    typeof c.notes === 'string' &&
    (CONTRIBUTION_STATUSES as readonly string[]).includes(String(c.status)) &&
    (CONTRIBUTION_ORIGINS as readonly string[]).includes(String(c.origin))
  );
}

/** Ilegible (esquema, ids o tipos inesperados) → `null`, sin reescribirlo. */
export function toCommonFund(record: CommonFundRecord): CommonFund | null {
  const createdAt = parseInstant(String(record.createdAt ?? ''));
  const updatedAt = parseInstant(String(record.updatedAt ?? ''));
  const d = record.data as unknown as FundData | undefined;
  if (
    record.schemaVersion !== COMMON_FUND_RECORD_SCHEMA ||
    !createdAt ||
    !updatedAt ||
    !Number.isSafeInteger(record.version) ||
    record.version < 1 ||
    !isUuid(record.tripId) ||
    !d ||
    typeof d.closed !== 'boolean' ||
    !Array.isArray(d.contributions) ||
    !d.contributions.every(isContribution)
  ) {
    return null;
  }
  return {
    tripId: record.tripId as TripId,
    closed: d.closed,
    contributions: d.contributions.map((c) => ({
      ...c,
      id: c.id as ContributionId,
      memberId: c.memberId as MemberId,
      legacyId: c.legacyId ?? null,
    })),
    legacyImport: (d.legacyImport as FundLegacyImport | null) ?? null,
    meta: { createdAt, updatedAt, version: record.version },
  };
}

/**
 * Adaptador Dexie de CommonFundRepository (tabla `commonFunds`, clave `tripId`): un registro por viaje
 * con los aportes dentro. Control optimista (O2). Un registro ilegible se lee como «sin fondo» y no se
 * reescribe: el siguiente `save` falla por versión, así que tampoco se pisa.
 */
@Injectable()
export class DexieCommonFundRepository extends CommonFundRepository {
  private readonly tables = inject(FinanceDbTables);

  async get(tripId: TripId): Promise<CommonFund | null> {
    const record = await this.tables.commonFunds.get(tripId);
    return record ? toCommonFund(record) : null;
  }

  async save(fund: CommonFund): Promise<void> {
    const table = this.tables.commonFunds;
    await table.db.transaction('rw', table, async () => {
      const stored = await table.get(fund.tripId);
      if ((stored?.version ?? 0) !== fund.meta.version - 1) {
        throw new ConcurrencyConflictError('CommonFund', fund.tripId);
      }
      await table.put(toCommonFundRecord(fund));
    });
  }

  async delete(tripId: TripId): Promise<void> {
    await this.tables.commonFunds.delete(tripId);
  }
}
