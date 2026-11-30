import { Injectable, inject } from '@angular/core';
import { GetPendingTripPayloadQuery } from '@/features/data-portability/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  LegacyFinancePayloadReader,
  type LegacyFinancePayload,
} from '../../application/legacy-finance-payload-reader';

/**
 * Adaptador ACL de LegacyFinancePayloadReader sobre la public-api de data-portability (B1). Solo
 * lectura: el payload no se borra ni se reescribe (lo sigue usando el export).
 */
@Injectable()
export class PendingPayloadFinanceReader extends LegacyFinancePayloadReader {
  private readonly pending = inject(GetPendingTripPayloadQuery);

  async read(tripId: TripId): Promise<LegacyFinancePayload | null> {
    const payload = await this.pending.execute(tripId);
    if (!payload) return null;
    const { payments, fund, subgroups } = payload.booking;
    return {
      tripId,
      payments,
      fund: { closed: fund.closed, contributions: fund.contributions },
      subgroups,
      idMap: payload.legacy?.idMap ?? {},
    };
  }
}
