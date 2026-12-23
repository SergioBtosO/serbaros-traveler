import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { notInAccountYet } from '@/shared/infrastructure/http/account-errors';
import {
  commandRoute,
  portRoute,
  viewRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { renderActivityText } from '@/shared/kernel/domain/activity';
import { DeleteTrip } from './application/delete-trip.use-case';
import { DuplicateTrip } from './application/duplicate-trip.use-case';
import { RemoveGroup, SaveGroup } from './application/group.use-cases';
import { ImportTrip } from './application/import-trip.use-case';
import { ListTripsQuery } from './application/list-trips.query';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from './application/member.use-cases';
import {
  AddOrigin,
  RemoveOrigin,
  SetResidents,
  UpdateOrigin,
} from './application/origin.use-cases';
import { RenameLinkedMembers } from './application/rename-linked-members.use-case';
import { SetTripCover } from './application/set-trip-cover.use-case';
import { ClearTripActivity, GetTripActivityQuery } from './application/trip-activity.use-cases';
import { TripRepository } from './application/trip-repository';
import { UpdateTripDefinition } from './application/update-trip-definition.use-case';
import { AccountTripsApi } from './infrastructure/http/account-trips-api';

/**
 * Viajes de la cuenta (TV2-011). **No se compone todavía**: lo activa la historia de acceso con
 * `provideTripsFeature(withTripsAccount)`. `CreateTrip` tampoco se enruta: allí se decide dónde crear.
 */
export const TRIPS_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountTripsApi,
      useFactory: (api: AccountApi, accounts: AccountTrips) => new AccountTripsApi(api, accounts),
      deps: [AccountApi, AccountTrips],
    },
  ],
  routes: [
    portRoute(TripRepository, (c) => ({ get: (id) => c.get(AccountTripsApi).get(id) }), {
      across: (c) => ({
        list: () => c.get(AccountTripsApi).listWith(() => c.local.list()),
      }),
    }),
    commandRoute(UpdateTripDefinition, (c) => (i) => c.get(AccountTripsApi).updateDefinition(i)),
    commandRoute(DeleteTrip, (c) => (tripId) => c.get(AccountTripsApi).delete(tripId)),
    commandRoute(DuplicateTrip, () => () => notInAccountYet()),
    commandRoute(SetTripCover, () => () => notInAccountYet()),
    commandRoute(AddMember, (c) => (i) => c.get(AccountTripsApi).addMember(i)),
    commandRoute(UpdateMember, (c) => (i) => c.get(AccountTripsApi).updateMember(i)),
    commandRoute(SetMemberStatus, (c) => (i) => c.get(AccountTripsApi).setMemberStatus(i)),
    commandRoute(DeactivateMember, (c) => (i) => c.get(AccountTripsApi).deactivateMember(i)),
    commandRoute(RemoveMember, (c) => (i) => c.get(AccountTripsApi).removeMember(i)),
    commandRoute(ConfigureMemberFields, (c) => (i) => c.get(AccountTripsApi).configureFields(i)),
    commandRoute(AddOrigin, (c) => (i) => c.get(AccountTripsApi).addOrigin(i)),
    commandRoute(UpdateOrigin, (c) => (i) => c.get(AccountTripsApi).updateOrigin(i)),
    commandRoute(RemoveOrigin, (c) => (i) => c.get(AccountTripsApi).removeOrigin(i)),
    commandRoute(SetResidents, (c) => (i) => c.get(AccountTripsApi).setResidents(i)),
    commandRoute(
      SaveGroup,
      (c) => (i) => c.get(AccountTripsApi).saveGroup(i, () => c.get(IdGenerator).next()),
    ),
    commandRoute(RemoveGroup, (c) => (i) => c.get(AccountTripsApi).removeGroup(i)),
    commandRoute(ClearTripActivity, (c) => (id) => c.get(AccountTripsApi).clearActivity(id)),
    // La bitácora de la cuenta la escribe el servidor.
    viewRoute(GetTripActivityQuery, (c) => async (tripId) => {
      const api = c.get(AccountTripsApi);
      const [trip, entries] = await Promise.all([api.get(tripId), api.activity(tripId)]);
      const names = new Map((trip?.members ?? []).map((m) => [m.id as string, m.name]));
      return entries.map(({ id, at, category, text }) => ({
        id,
        at,
        category,
        text: renderActivityText(text, (ref) => names.get(ref) ?? null),
      }));
    }),
  ],
  // El respaldo y el cambio de nombre del perfil son del dispositivo y van en una transacción.
  unrouted: [ListTripsQuery, ImportTrip, RenameLinkedMembers],
};

export const withTripsAccount = withAccount(TRIPS_ACCOUNT);
