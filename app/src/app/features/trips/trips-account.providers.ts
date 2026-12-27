import { Optional } from '@angular/core';
import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountFiles } from '@/shared/infrastructure/http/account-files';
import {
  commandRoute,
  portRoute,
  viewRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { TripAccesses } from '@/shared/kernel/application/trip-accesses';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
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
import { GetTripCoverQuery, SetTripCover } from './application/set-trip-cover.use-case';
import { ClearTripActivity, GetTripActivityQuery } from './application/trip-activity.use-cases';
import { TripRepository } from './application/trip-repository';
import { UpdateTripDefinition } from './application/update-trip-definition.use-case';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import { CreateTrip } from './application/create-trip.use-case';
import { CurrentTravelerReader } from './application/current-traveler-reader';
import { GetMemberPersonalDataQuery } from './application/get-member-personal-data.query';
import { LocateTrip } from './application/locate-trip.use-case';
import type { Trip } from './domain/trip';
import { AccountTripsApi } from './infrastructure/http/account-trips-api';

/**
 * Viajes de la cuenta (TV2-011, TV2-020). Se compone en `core/shell/shell-features.providers.ts`.
 */
export const TRIPS_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountTripsApi,
      useFactory: (
        api: AccountApi,
        files: AccountFiles,
        accounts: AccountTrips,
        accesses: TripAccesses,
        uploads: UploadedTrips | null,
      ) => new AccountTripsApi(api, files, accounts, accesses, uploads),
      deps: [AccountApi, AccountFiles, AccountTrips, TripAccesses, [new Optional(), UploadedTrips]],
    },
  ],
  routes: [
    portRoute(TripRepository, (c) => ({ get: (id) => c.get(AccountTripsApi).get(id) }), {
      across: (c) => ({
        list: () => c.get(AccountTripsApi).listWith(() => c.local.list()),
      }),
    }),
    // Un viaje nuevo no está en ningún sitio: decide la persona, no el id.
    portRoute(CreateTrip, () => ({}), {
      across: (c) => ({
        execute: async (definition, place) => {
          if (place !== 'account' || !c.get(AccountTrips).signedIn()) {
            return c.local.execute(definition, place);
          }
          const organizer = await c.get(CurrentTravelerReader).current();
          return c.get(AccountTripsApi).create(definition, organizer?.name ?? null);
        },
      }),
    }),
    portRoute(LocateTrip, () => ({}), {
      across: (c) => ({
        execute: async (tripId) => {
          const accounts = c.get(AccountTrips);
          if (!accounts.signedIn() || accounts.has(tripId)) return;
          if (await c.get(TripRepository).get(tripId)) return;
          try {
            await c.get(AccountTripsApi).get(tripId);
          } catch (cause) {
            // `AccountApi` ya ha avisado del fallo.
            if (!(cause instanceof ApiError)) throw cause;
          }
        },
      }),
    }),
    viewRoute(GetMemberPersonalDataQuery, (c) => async (tripId, memberId) => {
      try {
        const data = await c.get(AccountTripsApi).personalData(tripId, memberId);
        return { kind: 'read', data };
      } catch (cause) {
        if (!(cause instanceof ApiError)) throw cause;
        return { kind: cause.code === 'PERMISSION_DENIED' ? 'hidden' : 'failed' };
      }
    }),
    commandRoute(UpdateTripDefinition, (c) => (i) => c.get(AccountTripsApi).updateDefinition(i)),
    commandRoute(DeleteTrip, (c) => (tripId) => c.get(AccountTripsApi).delete(tripId), {
      keepsOriginal: true,
    }),
    commandRoute(DuplicateTrip, (c) => (tripId) => c.get(AccountTripsApi).duplicate(tripId), {
      keepsOriginal: true,
    }),
    commandRoute(SetTripCover, (c) => (i) => c.get(AccountTripsApi).setCover(i)),
    portRoute(GetTripCoverQuery, (c) => {
      const execute = async (trip: Trip) => {
        const { cover } = trip.definition;
        return cover && c.get(AccountFiles).read(trip.id, cover.fileId);
      };
      return {
        execute,
        byId: async (tripId) => {
          const trip = await c
            .get(AccountTripsApi)
            .get(tripId)
            .catch(() => null);
          return trip && execute(trip);
        },
      };
    }),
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
