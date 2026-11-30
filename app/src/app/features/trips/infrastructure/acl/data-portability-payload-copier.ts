import { Injectable, inject } from '@angular/core';
import { CopyPendingTripPayload } from '@/features/data-portability/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { LegacyPayloadCopier } from '../../application/legacy-payload-copier';

/** Adaptador ACL de LegacyPayloadCopier sobre la public-api de data-portability (B1). */
@Injectable()
export class DataPortabilityPayloadCopier extends LegacyPayloadCopier {
  private readonly copyPayload = inject(CopyPendingTripPayload);

  copy(from: TripId, to: TripId, ids: ReadonlyMap<string, string>): Promise<void> {
    return this.copyPayload.execute(from, to, ids);
  }
}
