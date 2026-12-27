import { inject, Injectable } from '@angular/core';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { BundlePartReader, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { TripId } from '@/shared/kernel/domain/ids';
import { GetPendingTripPayloadQuery } from '../../application/pending-trip-payload.query';

/**
 * No pone datos: las demás features convierten lo pendiente de la versión anterior. Pero tratan uno
 * ilegible como si no hubiera, y al subir hay que saberlo.
 */
@Injectable()
export class PendingBundlePart extends BundlePartReader {
  private readonly payloads = inject(GetPendingTripPayloadQuery);
  private readonly tables = inject(DataPortabilityDbTables);

  async read(tripId: TripId): Promise<BundlePart> {
    const stored = await this.tables.legacyPayloads.where('tripId').equals(tripId).count();
    const payload = stored ? await this.payloads.execute(tripId).catch(() => null) : null;
    return { data: {}, unreadable: payload ? 0 : stored, attachments: [] };
  }
}
