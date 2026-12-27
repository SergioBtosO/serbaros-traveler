import { AccountApi } from '@/shared/infrastructure/http/account-api';
import { AccountFiles } from '@/shared/infrastructure/http/account-files';
import {
  commandRoute,
  portRoute,
  viewRoute,
  withAccount,
  type FeatureAccount,
} from '@/shared/infrastructure/http/account-routing';
import {
  AddAgendaEntry,
  RemoveAgendaEntry,
  UpdateAgendaEntry,
} from './application/agenda-entry.use-cases';
import { AgendaEntryRepository, ExperienceRepository } from './application/agenda-repositories';
import { ConsumeLegacyAgendaPayload } from './application/consume-legacy-agenda.use-case';
import {
  GetExperiencePhoto,
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from './application/experience.use-cases';
import { LegacyAgendaPayloadReader } from './application/legacy-agenda-payload-reader';
import { CopyTripAgenda, RemoveTripAgenda } from './application/trip-agenda.use-cases';
import { AccountAgendaApi } from './infrastructure/http/account-agenda-api';
import { ok } from '@/shared/kernel/domain/result';

/**
 * Agenda de los viajes de la cuenta (TV2-011). Se componen en `core/shell/shell-features.providers.ts`.
 */
export const AGENDA_ACCOUNT: FeatureAccount = {
  providers: [
    {
      provide: AccountAgendaApi,
      useFactory: (api: AccountApi, files: AccountFiles) => new AccountAgendaApi(api, files),
      deps: [AccountApi, AccountFiles],
    },
  ],
  routes: [
    portRoute(AgendaEntryRepository, (c) => ({
      listByTrip: (tripId) => c.get(AccountAgendaApi).listEntries(tripId),
    })),
    portRoute(ExperienceRepository, (c) => ({
      get: (tripId, key) => c.get(AccountAgendaApi).experience(tripId, key),
      listByTrip: (tripId) => c.get(AccountAgendaApi).listExperiences(tripId),
    })),
    // Un viaje subido conserva su id: sus datos antiguos sin migrar ya están en la cuenta.
    portRoute(LegacyAgendaPayloadReader, () => ({ read: async () => null })),
    commandRoute(ConsumeLegacyAgendaPayload, () => async () => ok({ status: 'none' })),
    commandRoute(
      AddAgendaEntry,
      (c) => (tripId, draft) => c.get(AccountAgendaApi).add(tripId, draft),
    ),
    commandRoute(
      UpdateAgendaEntry,
      (c) => (tripId, id, draft) => c.get(AccountAgendaApi).update(tripId, id, draft),
    ),
    commandRoute(
      RemoveAgendaEntry,
      (c) => (tripId, id) => c.get(AccountAgendaApi).remove(tripId, id),
    ),
    commandRoute(UpdateExperience, (c) => (i) => c.get(AccountAgendaApi).updateExperience(i)),
    commandRoute(SetExperiencePhoto, (c) => (i) => c.get(AccountAgendaApi).setPhoto(i)),
    commandRoute(
      RemoveExperiencePhoto,
      (c) => (tripId, key) => c.get(AccountAgendaApi).removePhoto(tripId, key),
    ),
    viewRoute(
      GetExperiencePhoto,
      (c) => (tripId, fileId) => c.get(AccountFiles).read(tripId, fileId),
    ),
  ],
  // Copiar y borrar un viaje del dispositivo van en una transacción.
  unrouted: [CopyTripAgenda, RemoveTripAgenda],
};

export const withAgendaAccount = withAccount(AGENDA_ACCOUNT);
