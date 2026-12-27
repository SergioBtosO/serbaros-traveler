import { inject, Injectable } from '@angular/core';
import { FinanceDbTables } from '@/shared/infrastructure/db/finance-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TripId } from '@/shared/kernel/domain/ids';
import { PaymentRepository, TripExchangeRatesRepository } from '../../application/finance-ports';
import { FundWorkspace, GetTripGroupsQuery } from '../../application/fund.use-cases';
import { GetTripBalanceQuery } from '../../application/get-trip-balance.query';
import { PaymentsWorkspace } from '../../application/payments-workspace';
import type { Payment } from '../../domain/payment';

const GROUP_TYPES = ['couple', 'family', 'room', 'friends', 'group'] as const;

const fromPayment = (payment: Payment): Schemas['BundlePayment'] => ({
  id: payment.id,
  createdAt: payment.meta.createdAt,
  from: payment.from,
  to: payment.to,
  amount: payment.amount,
  type: payment.type,
  date: payment.date,
  method: payment.method,
  notes: payment.notes,
  appliedRate: payment.appliedRate,
  receiptFileId: null,
  receiptName: '',
});

/** Pagos, fondo, tasas, saldos y los subgrupos de la versión anterior, que solo lee el Balance. */
@Injectable()
export class FinanceBundlePart extends BundlePartReader {
  private readonly payments = inject(PaymentsWorkspace);
  private readonly storedPayments = inject(PaymentRepository);
  private readonly funds = inject(FundWorkspace);
  private readonly rates = inject(TripExchangeRatesRepository);
  private readonly balance = inject(GetTripBalanceQuery);
  private readonly groups = inject(GetTripGroupsQuery);
  private readonly tables = inject(FinanceDbTables);
  private readonly ids = inject(IdGenerator);

  async read(tripId: TripId): Promise<BundlePart | null> {
    const [payments, fund, rates, balance, groups] = await Promise.all([
      this.payments.list(tripId),
      this.funds.read(tripId),
      this.rates.get(tripId),
      this.balance.execute(tripId),
      this.groups.execute(tripId),
    ]);
    if (!balance) return null;
    return {
      data: {
        payments: payments.map(fromPayment),
        commonFund:
          fund.stored || fund.fromLegacy
            ? {
                closed: fund.fund.closed,
                contributions: fund.fund.contributions.map((c) => ({
                  id: c.id,
                  memberId: c.memberId,
                  amount: c.amount,
                  date: c.date,
                  method: c.method,
                  notes: c.notes,
                  amountEur: c.amountEur,
                  appliedRate: c.appliedRate,
                  status: c.status,
                  origin: c.origin,
                })),
                ...(fund.orphans
                  ? {
                      legacyOrphans: {
                        count: fund.orphans.count,
                        amountEur: fund.orphans.amountEur,
                      },
                    }
                  : {}),
              }
            : null,
        exchangeRates: rates && { localVersion: rates.meta.version, overrides: rates.rates },
      },
      unreadable: await this.unreadable(tripId, fund.stored, rates !== null),
      attachments: payments.flatMap(({ id, receipt, receiptName }) =>
        receipt
          ? [
              {
                purpose: 'payment-receipt' as const,
                owner: id,
                file: receipt,
                name: receiptName,
              },
            ]
          : [],
      ),
      netBalances: balance.settlement.balances.map(({ memberId, net }) => ({
        memberId,
        netMinor: net.amountMinor,
      })),
      legacyGroups: (groups ?? [])
        .filter((group) => group.source === 'legacy')
        .map((group) => {
          const types = GROUP_TYPES.filter((type) => group.types.includes(type));
          return {
            id: this.ids.next(),
            name: group.name,
            types: types.length ? types : ['group'],
            memberIds: [...new Set(group.members.map((member) => member.id))],
          };
        }),
    };
  }

  private async unreadable(tripId: TripId, fund: boolean, rates: boolean): Promise<number> {
    const { payments, commonFunds, tripExchangeRates } = this.tables;
    const [savedPayments, funds, ownRates, readable] = await Promise.all([
      payments.where('tripId').equals(tripId).count(),
      commonFunds.where('tripId').equals(tripId).count(),
      tripExchangeRates.where('tripId').equals(tripId).count(),
      this.storedPayments.listByTrip(tripId),
    ]);
    return savedPayments - readable.length + (fund ? 0 : funds) + (rates ? 0 : ownRates);
  }
}
