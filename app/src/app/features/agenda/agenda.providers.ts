import { deviceOnly, type ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import {
  AddAgendaEntry,
  RemoveAgendaEntry,
  UpdateAgendaEntry,
} from './application/agenda-entry.use-cases';
import { AgendaMigrationLog } from './application/agenda-migration-log';
import { AgendaRouteReader, AgendaTripReader } from './application/agenda-readers';
import { AgendaEntryRepository, ExperienceRepository } from './application/agenda-repositories';
import {
  CountAgendaSummaries,
  GetAgendaSummariesQuery,
} from './application/agenda-summaries.query';
import { BookingItemsReader } from './application/booking-items-reader';
import { ConsumeLegacyAgendaPayload } from './application/consume-legacy-agenda.use-case';
import {
  GetExperiencePhoto,
  RemoveExperiencePhoto,
  SetExperiencePhoto,
  UpdateExperience,
} from './application/experience.use-cases';
import { GetTripAgendaQuery } from './application/get-trip-agenda.query';
import { LegacyAgendaPayloadReader } from './application/legacy-agenda-payload-reader';
import {
  CopyTripAgenda,
  CopyTripAgendaWithRepositories,
  RemoveTripAgenda,
  RemoveTripAgendaWithRepositories,
} from './application/trip-agenda.use-cases';
import { BookingsBookingItemsReader } from './infrastructure/acl/bookings-booking-items-reader';
import {
  PlanningAgendaRouteReader,
  TripsAgendaTripReader,
} from './infrastructure/acl/feature-agenda-readers';
import { PendingPayloadAgendaReader } from './infrastructure/acl/pending-payload-agenda-reader';
import { DexieAgendaMigrationLog } from './infrastructure/dexie/dexie-agenda-migration-log';
import {
  DexieAgendaEntryRepository,
  DexieExperienceRepository,
} from './infrastructure/dexie/dexie-agenda-repositories';
import { ExportTripAgenda, RestoreTripAgenda } from './application/trip-agenda-portability';
import {
  RepositoryExportTripAgenda,
  RepositoryRestoreTripAgenda,
} from './infrastructure/dexie/dexie-trip-agenda-portability';

/**
 * Composición DI de agenda (hexagonal §6, TV1-033). Va en el inyector diferido del shell (ADR-023).
 * El calendario es derivado (no hay caché que invalidar en V1), así que agenda no se suscribe a
 * `AgendaRouteChanged`: cada lectura usa la ruta de agenda vigente.
 */
export function provideAgendaFeature(
  decorate: ProviderDecorator = deviceOnly,
): EnvironmentProviders {
  return makeEnvironmentProviders(
    decorate([
      { provide: AgendaEntryRepository, useClass: DexieAgendaEntryRepository },
      { provide: ExperienceRepository, useClass: DexieExperienceRepository },
      { provide: AgendaMigrationLog, useClass: DexieAgendaMigrationLog },
      { provide: ExportTripAgenda, useClass: RepositoryExportTripAgenda },
      { provide: RestoreTripAgenda, useClass: RepositoryRestoreTripAgenda },
      { provide: AgendaTripReader, useClass: TripsAgendaTripReader },
      { provide: AgendaRouteReader, useClass: PlanningAgendaRouteReader },
      { provide: BookingItemsReader, useClass: BookingsBookingItemsReader },
      { provide: LegacyAgendaPayloadReader, useClass: PendingPayloadAgendaReader },
      {
        provide: GetAgendaSummariesQuery,
        useFactory: (e: AgendaEntryRepository, x: ExperienceRepository) =>
          new CountAgendaSummaries(e, x),
        deps: [AgendaEntryRepository, ExperienceRepository],
      },
      {
        provide: CopyTripAgenda,
        useFactory: (
          e: AgendaEntryRepository,
          x: ExperienceRepository,
          r: AgendaRouteReader,
          f: FileStorage,
          ids: IdGenerator,
        ) => new CopyTripAgendaWithRepositories(e, x, r, f, ids),
        deps: [
          AgendaEntryRepository,
          ExperienceRepository,
          AgendaRouteReader,
          FileStorage,
          IdGenerator,
        ],
      },
      {
        provide: RemoveTripAgenda,
        useFactory: (e: AgendaEntryRepository, x: ExperienceRepository, l: AgendaMigrationLog) =>
          new RemoveTripAgendaWithRepositories(e, x, l),
        deps: [AgendaEntryRepository, ExperienceRepository, AgendaMigrationLog],
      },
      {
        provide: GetTripAgendaQuery,
        useFactory: (
          t: AgendaTripReader,
          r: AgendaRouteReader,
          b: BookingItemsReader,
          e: AgendaEntryRepository,
          x: ExperienceRepository,
          c: Clock,
        ) => new GetTripAgendaQuery(t, r, b, e, x, c),
        deps: [
          AgendaTripReader,
          AgendaRouteReader,
          BookingItemsReader,
          AgendaEntryRepository,
          ExperienceRepository,
          Clock,
        ],
      },
      {
        provide: AddAgendaEntry,
        useFactory: (e: AgendaEntryRepository, ids: IdGenerator, c: Clock) =>
          new AddAgendaEntry(e, ids, c),
        deps: [AgendaEntryRepository, IdGenerator, Clock],
      },
      {
        provide: UpdateAgendaEntry,
        useFactory: (e: AgendaEntryRepository, c: Clock) => new UpdateAgendaEntry(e, c),
        deps: [AgendaEntryRepository, Clock],
      },
      {
        provide: RemoveAgendaEntry,
        useFactory: (
          e: AgendaEntryRepository,
          x: ExperienceRepository,
          f: FileStorage,
          tx: TransactionRunner,
        ) => new RemoveAgendaEntry(e, x, f, tx),
        deps: [AgendaEntryRepository, ExperienceRepository, FileStorage, TransactionRunner],
      },
      {
        provide: UpdateExperience,
        useFactory: (x: ExperienceRepository, c: Clock) => new UpdateExperience(x, c),
        deps: [ExperienceRepository, Clock],
      },
      {
        provide: SetExperiencePhoto,
        useFactory: (
          x: ExperienceRepository,
          f: FileStorage,
          ic: ImageCompressor,
          ids: IdGenerator,
          tx: TransactionRunner,
          c: Clock,
        ) => new SetExperiencePhoto(x, f, ic, ids, tx, c),
        deps: [
          ExperienceRepository,
          FileStorage,
          ImageCompressor,
          IdGenerator,
          TransactionRunner,
          Clock,
        ],
      },
      {
        provide: RemoveExperiencePhoto,
        useFactory: (x: ExperienceRepository, f: FileStorage, tx: TransactionRunner, c: Clock) =>
          new RemoveExperiencePhoto(x, f, tx, c),
        deps: [ExperienceRepository, FileStorage, TransactionRunner, Clock],
      },
      {
        provide: GetExperiencePhoto,
        useFactory: (f: FileStorage) => new GetExperiencePhoto(f),
        deps: [FileStorage],
      },
      {
        provide: ConsumeLegacyAgendaPayload,
        useFactory: (
          p: LegacyAgendaPayloadReader,
          l: AgendaMigrationLog,
          r: AgendaRouteReader,
          b: BookingItemsReader,
          e: AgendaEntryRepository,
          x: ExperienceRepository,
          f: FileStorage,
          ids: IdGenerator,
          tx: TransactionRunner,
          c: Clock,
        ) => new ConsumeLegacyAgendaPayload(p, l, r, b, e, x, f, ids, tx, c),
        deps: [
          LegacyAgendaPayloadReader,
          AgendaMigrationLog,
          AgendaRouteReader,
          BookingItemsReader,
          AgendaEntryRepository,
          ExperienceRepository,
          FileStorage,
          IdGenerator,
          TransactionRunner,
          Clock,
        ],
      },
    ]),
  );
}
