import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { AccountApi } from './account-api';
import { AccountFiles } from './account-files';
import { TravelerApi } from './traveler-api';

/** Cliente de la API para los viajes de la cuenta. Sin sesión no envía nada (`AccountTrips`). */
export function provideAccountApi(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TravelerApi, useFactory: () => new TravelerApi() },
    {
      provide: AccountApi,
      useFactory: (h: TravelerApi, a: AccountTrips, ids: IdGenerator, copy: AccountCopy) =>
        new AccountApi(h, a, ids, copy),
      deps: [TravelerApi, AccountTrips, IdGenerator, AccountCopy],
    },
    {
      provide: AccountFiles,
      useFactory: (api: AccountApi, a: AccountTrips, ids: IdGenerator, c: ImageCompressor) =>
        new AccountFiles(api, a, ids, c),
      deps: [AccountApi, AccountTrips, IdGenerator, ImageCompressor],
    },
  ]);
}
