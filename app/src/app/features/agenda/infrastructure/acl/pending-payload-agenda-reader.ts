import { Injectable, inject } from '@angular/core';
import { GetPendingTripPayloadQuery } from '@/features/data-portability/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import {
  LegacyAgendaPayloadReader,
  type LegacyAgendaPayload,
} from '../../application/legacy-agenda-payload-reader';

/** Adaptador ACL de LegacyAgendaPayloadReader sobre la public-api de data-portability (B1). */
@Injectable()
export class PendingPayloadAgendaReader extends LegacyAgendaPayloadReader {
  private readonly pending = inject(GetPendingTripPayloadQuery);

  async read(tripId: TripId): Promise<LegacyAgendaPayload | null> {
    const payload = await this.pending.execute(tripId);
    if (!payload) return null;
    return {
      tripId,
      entries: payload.agenda.entries,
      experiences: payload.agenda.meta,
      idMap: payload.legacy?.idMap ?? {},
    };
  }
}
