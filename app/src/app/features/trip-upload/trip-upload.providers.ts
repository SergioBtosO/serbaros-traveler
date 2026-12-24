import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import { DeviceTripCopier, UploadGateway, UploadSource } from './application/upload-ports';
import { ReviewUpload, UploadTrip } from './application/upload-trip.use-cases';
import { DuplicateDeviceTrip } from './infrastructure/device-trip-copier';
import { DeviceUploadSource } from './infrastructure/http/device-upload-source';
import { AccountUploadGateway } from './infrastructure/http/account-upload-gateway';

/** Subida única de un viaje del dispositivo (TV2-023). Va en su ruta, con las features del dispositivo. */
export function provideTripUpload(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: UploadSource, useClass: DeviceUploadSource },
    { provide: DeviceTripCopier, useClass: DuplicateDeviceTrip },
    {
      provide: UploadGateway,
      useFactory: (api: AccountApi, ids: IdGenerator) => new AccountUploadGateway(api, ids),
      deps: [AccountApi, IdGenerator],
    },
    ...[ReviewUpload, UploadTrip].map((UseCase) => ({
      provide: UseCase,
      useFactory: (s: UploadSource, g: UploadGateway, u: UploadedTrips, a: AccountTrips) =>
        new UseCase(s, g, u, a),
      deps: [UploadSource, UploadGateway, UploadedTrips, AccountTrips],
    })),
  ]);
}
