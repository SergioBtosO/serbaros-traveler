import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { AccountApi } from './account-api';
import { TravelerApi } from './traveler-api';

/** Cliente de la API. No se compone todavía: lo activa la historia de acceso, con su `AccountTrips`. */
export function provideAccountApi(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TravelerApi, useFactory: () => new TravelerApi() },
    {
      provide: AccountApi,
      useFactory: (h: TravelerApi, a: AccountTrips, ids: IdGenerator) => new AccountApi(h, a, ids),
      deps: [TravelerApi, AccountTrips, IdGenerator],
    },
  ]);
}
