import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountFiles } from '@/shared/infrastructure/http/account-files';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import { SendAttachments } from './application/send-attachments.use-case';
import {
  AttachmentGateway,
  DeviceTripCopier,
  UploadGateway,
  UploadSource,
} from './application/upload-ports';
import { ReviewUpload, UploadTrip } from './application/upload-trip.use-cases';
import { DuplicateDeviceTrip } from './infrastructure/device-trip-copier';
import { DeviceUploadSource } from './infrastructure/http/device-upload-source';
import { AccountAttachmentGateway } from './infrastructure/http/account-attachment-gateway';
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
    {
      provide: AttachmentGateway,
      useFactory: (api: AccountApi, files: AccountFiles) =>
        new AccountAttachmentGateway(api, files),
      deps: [AccountApi, AccountFiles],
    },
    {
      provide: ReviewUpload,
      useFactory: (s: UploadSource, g: UploadGateway, u: UploadedTrips, a: AccountTrips) =>
        new ReviewUpload(s, g, u, a),
      deps: [UploadSource, UploadGateway, UploadedTrips, AccountTrips],
    },
    {
      provide: UploadTrip,
      useFactory: (
        s: UploadSource,
        g: UploadGateway,
        u: UploadedTrips,
        a: AccountTrips,
        f: AttachmentGateway,
        ids: IdGenerator,
      ) => new UploadTrip(s, g, u, a, f, ids),
      deps: [
        UploadSource,
        UploadGateway,
        UploadedTrips,
        AccountTrips,
        AttachmentGateway,
        IdGenerator,
      ],
    },
    {
      provide: SendAttachments,
      useFactory: (s: UploadSource, g: AttachmentGateway, u: UploadedTrips) =>
        new SendAttachments(s, g, u),
      deps: [UploadSource, AttachmentGateway, UploadedTrips],
    },
  ]);
}
