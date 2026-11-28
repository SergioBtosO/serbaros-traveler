import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetPendingTripPayloadQuery } from './application/pending-trip-payload.query';
import { PendingTripPayloadStore } from './application/pending-trip-payload-store';
import { DexiePendingTripPayloadStore } from './infrastructure/dexie/dexie-pending-trip-payload-store';

/**
 * Lectura del payload legacy pendiente para las features del shell (S05–S06, B1). Va en el inyector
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
  ]);
}
