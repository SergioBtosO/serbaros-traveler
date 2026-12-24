import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GetTripQuery } from '@/features/trips/public-api';
import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { TripAccessGateway, TripMemberNames } from './application/access-ports';
import { GetTripAccessQuery } from './application/trip-access';
import { TripsMemberNames } from './infrastructure/acl/trips-member-names';
import { AccountAccessGateway } from './infrastructure/http/account-access-gateway';

/** Pantalla «Accesos» de un viaje (TV2-021). Va en el shell, con `AccountApi`. */
export function provideTripAccess(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: TripAccessGateway,
      useFactory: (api: AccountApi, accesses: TripAccesses) =>
        new AccountAccessGateway(api, accesses),
      deps: [AccountApi, TripAccesses],
    },
    {
      provide: TripMemberNames,
      useFactory: (getTrip: GetTripQuery) => new TripsMemberNames(getTrip),
      deps: [GetTripQuery],
    },
    {
      provide: GetTripAccessQuery,
      useFactory: (gateway: TripAccessGateway, names: TripMemberNames) =>
        new GetTripAccessQuery(gateway, names),
      deps: [TripAccessGateway, TripMemberNames],
    },
  ]);
}
