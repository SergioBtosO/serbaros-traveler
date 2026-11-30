import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { CopyPendingTripPayload } from './application/copy-pending-trip-payload.use-case';
import { PayloadConsumptionMarks } from './application/payload-consumption-marks';
import { GetPendingTripPayloadQuery } from './application/pending-trip-payload.query';
import { PendingTripPayloadStore } from './application/pending-trip-payload-store';
import { FeaturePayloadConsumptionMarks } from './infrastructure/acl/feature-payload-consumption-marks';
import { DexiePendingTripPayloadStore } from './infrastructure/dexie/dexie-pending-trip-payload-store';

/**
 * Lectura del payload legacy pendiente para las features del shell (S05–S06, B1), y su copia al
 * duplicar un viaje. Va en el inyector
 * diferido del shell, sin el resto de data-portability (que sigue en su ruta `respaldo`).
 */
export function providePendingTripPayloads(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: PendingTripPayloadStore, useClass: DexiePendingTripPayloadStore },
    {
      provide: GetPendingTripPayloadQuery,
      useFactory: (s: PendingTripPayloadStore) => new GetPendingTripPayloadQuery(s),
      deps: [PendingTripPayloadStore],
    },
    // DuplicateTrip (trips) copia el payload sin lo consumido; las marcas vienen de bookings y agenda.
    { provide: PayloadConsumptionMarks, useClass: FeaturePayloadConsumptionMarks },
    {
      provide: CopyPendingTripPayload,
      useFactory: (s: PendingTripPayloadStore, m: PayloadConsumptionMarks, i: IdGenerator) =>
        new CopyPendingTripPayload(s, m, i),
      deps: [PendingTripPayloadStore, PayloadConsumptionMarks, IdGenerator],
    },
  ]);
}
