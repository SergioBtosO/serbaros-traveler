import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { InvitationGateway, InvitationTokenStore } from './application/access-ports';
import { ReceivedInvitation } from './application/received-invitation';
import { AccountInvitationGateway } from './infrastructure/http/account-invitation-gateway';
import { SessionInvitationTokenStore } from './infrastructure/session-invitation-token-store';

/** `/invitacion`: va fuera del shell, porque quien la abre puede no haber usado nunca la app. */
export function provideReceivedInvitation(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: InvitationTokenStore, useFactory: () => new SessionInvitationTokenStore() },
    {
      provide: InvitationGateway,
      useFactory: (api: AccountApi, accounts: AccountTrips, accesses: TripAccesses) =>
        new AccountInvitationGateway(api, accounts, accesses),
      deps: [AccountApi, AccountTrips, TripAccesses],
    },
    {
      provide: ReceivedInvitation,
      useFactory: (tokens: InvitationTokenStore, gateway: InvitationGateway) =>
        new ReceivedInvitation(tokens, gateway),
      deps: [InvitationTokenStore, InvitationGateway],
    },
  ]);
}
