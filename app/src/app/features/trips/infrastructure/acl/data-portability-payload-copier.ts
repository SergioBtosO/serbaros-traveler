import { Injectable, Injector, inject } from '@angular/core';
import { CopyPendingTripPayload } from '@/features/data-portability/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { LegacyPayloadCopier } from '../../application/legacy-payload-copier';

/**
 * Adaptador ACL de LegacyPayloadCopier sobre la public-api de data-portability (B1). Resuelve
 * `CopyPendingTripPayload` al duplicar, no al construirse: `DuplicateTrip` se inyecta en el dashboard
 * al cargarlo y así no arrastra la cadena de data-portability (store, marcas de bookings y agenda)
 * hasta que hace falta.
 */
@Injectable()
export class DataPortabilityPayloadCopier extends LegacyPayloadCopier {
  private readonly injector = inject(Injector);

  copy(from: TripId, to: TripId, ids: ReadonlyMap<string, string>): Promise<void> {
    return this.injector.get(CopyPendingTripPayload).execute(from, to, ids);
  }
}
