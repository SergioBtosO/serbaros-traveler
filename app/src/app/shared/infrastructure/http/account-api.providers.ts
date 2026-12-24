import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { AccountApi } from './account-api';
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
  ]);
}
