import { GetMemberPersonalDataQuery } from './application/get-member-personal-data.query';
import { DeviceLocateTrip, LocateTrip } from './application/locate-trip.use-case';
import { deviceOnly, type ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import { type EnvironmentProviders, makeEnvironmentProviders, Optional } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import { TripScopedDataEraser } from '@/shared/kernel/application/trip-scoped-data-eraser';
import { CreateTrip } from './application/create-trip.use-case';
import { CurrentTravelerReader } from './application/current-traveler-reader';
import { DeleteTrip } from './application/delete-trip.use-case';
import { DuplicateTrip } from './application/duplicate-trip.use-case';
import { GetTripQuery } from './application/get-trip.query';
import { ImportTrip } from './application/import-trip.use-case';
import { ListTripSummariesQuery } from './application/list-trip-summaries.query';
import { ListTripsQuery } from './application/list-trips.query';
import { RenameLinkedMembers } from './application/rename-linked-members.use-case';
import { GetTripCoverQuery, SetTripCover } from './application/set-trip-cover.use-case';
import { LegacyPayloadCopier } from './application/legacy-payload-copier';
import { TripDependents } from './application/trip-dependents';
import { TripRepository } from './application/trip-repository';
import { UpdateTripDefinition } from './application/update-trip-definition.use-case';
import { ClearTripActivity, GetTripActivityQuery } from './application/trip-activity.use-cases';
import { MemberReferences } from './application/member-references';
import {
  AddMember,
  ConfigureMemberFields,
  DeactivateMember,
  RemoveMember,
  SetMemberStatus,
  UpdateMember,
} from './application/member.use-cases';
import { TripEditor } from './application/trip-editor';
import { RemoveGroup, SaveGroup } from './application/group.use-cases';
import {
  AddOrigin,
  RemoveOrigin,
  SetResidents,
  UpdateOrigin,
} from './application/origin.use-cases';
import { RouteStopsReader } from './application/route-stops-reader';
import { TripCitySearch } from './application/city-search';
import { PlanningTripCitySearch } from './infrastructure/acl/planning-city-search';
import { PlanningRouteStopsReader } from './infrastructure/acl/planning-route-stops-reader';
import { BookingsMemberReferences } from './infrastructure/acl/bookings-member-references';
import { DataPortabilityPayloadCopier } from './infrastructure/acl/data-portability-payload-copier';
import { FeatureTripDependents } from './infrastructure/acl/feature-trip-dependents';
import { ProfileCurrentTravelerReader } from './infrastructure/acl/profile-current-traveler-reader';
import { DexieTripRepository } from './infrastructure/dexie/dexie-trip-repository';

/** Composición DI de trips (hexagonal-architecture §6). */
export function provideTripsFeature(
  decorate: ProviderDecorator = deviceOnly,
): EnvironmentProviders {
  return makeEnvironmentProviders(
    decorate([
      { provide: TripRepository, useClass: DexieTripRepository },
      { provide: CurrentTravelerReader, useClass: ProfileCurrentTravelerReader },
      { provide: TripDependents, useClass: FeatureTripDependents },
      { provide: LegacyPayloadCopier, useClass: DataPortabilityPayloadCopier },
      { provide: MemberReferences, useClass: BookingsMemberReferences },
      { provide: RouteStopsReader, useClass: PlanningRouteStopsReader },
      { provide: TripCitySearch, useClass: PlanningTripCitySearch },
      {
        provide: SaveGroup,
        useFactory: (e: TripEditor, ids: IdGenerator) => new SaveGroup(e, ids),
        deps: [TripEditor, IdGenerator],
      },
      {
        provide: RemoveGroup,
        useFactory: (e: TripEditor) => new RemoveGroup(e),
        deps: [TripEditor],
      },
      {
        provide: AddOrigin,
        useFactory: (e: TripEditor, ids: IdGenerator) => new AddOrigin(e, ids),
        deps: [TripEditor, IdGenerator],
      },
      {
        provide: UpdateOrigin,
        useFactory: (e: TripEditor) => new UpdateOrigin(e),
        deps: [TripEditor],
      },
      {
        provide: RemoveOrigin,
        useFactory: (e: TripEditor) => new RemoveOrigin(e),
        deps: [TripEditor],
      },
      {
        provide: SetResidents,
        useFactory: (e: TripEditor) => new SetResidents(e),
        deps: [TripEditor],
      },
      {
        provide: TripEditor,
        useFactory: (r: TripRepository, c: Clock, log: ActivityLog) => new TripEditor(r, c, log),
        deps: [TripRepository, Clock, ActivityLog],
      },
      {
        provide: AddMember,
        useFactory: (e: TripEditor, ids: IdGenerator) => new AddMember(e, ids),
        deps: [TripEditor, IdGenerator],
      },
      {
        provide: UpdateMember,
        useFactory: (e: TripEditor) => new UpdateMember(e),
        deps: [TripEditor],
      },
      {
        provide: SetMemberStatus,
        useFactory: (e: TripEditor) => new SetMemberStatus(e),
        deps: [TripEditor],
      },
      {
        provide: DeactivateMember,
        useFactory: (e: TripEditor) => new DeactivateMember(e),
        deps: [TripEditor],
      },
      {
        provide: RemoveMember,
        useFactory: (e: TripEditor, r: MemberReferences) => new RemoveMember(e, r),
        deps: [TripEditor, MemberReferences],
      },
      {
        provide: ConfigureMemberFields,
        useFactory: (e: TripEditor) => new ConfigureMemberFields(e),
        deps: [TripEditor],
      },
      {
        provide: CreateTrip,
        useFactory: (r: TripRepository, t: CurrentTravelerReader, ids: IdGenerator, c: Clock) =>
          new CreateTrip(r, t, ids, c),
        deps: [TripRepository, CurrentTravelerReader, IdGenerator, Clock],
      },
      {
        provide: GetTripActivityQuery,
        useFactory: (r: TripRepository, log: ActivityLog) => new GetTripActivityQuery(r, log),
        deps: [TripRepository, ActivityLog],
      },
      {
        provide: ClearTripActivity,
        useFactory: (log: ActivityLog) => new ClearTripActivity(log),
        deps: [ActivityLog],
      },
      {
        provide: UpdateTripDefinition,
        useFactory: (r: TripRepository, c: Clock, log: ActivityLog) =>
          new UpdateTripDefinition(r, c, log),
        deps: [TripRepository, Clock, ActivityLog],
      },
      {
        provide: DeleteTrip,
        useFactory: (
          r: TripRepository,
          d: TripDependents,
          tx: TransactionRunner,
          e: TripScopedDataEraser,
        ) => new DeleteTrip(r, d, tx, e),
        deps: [TripRepository, TripDependents, TransactionRunner, TripScopedDataEraser],
      },
      {
        provide: DuplicateTrip,
        useFactory: (
          r: TripRepository,
          d: TripDependents,
          tx: TransactionRunner,
          ids: IdGenerator,
          c: Clock,
          f: FileStorage,
          p: LegacyPayloadCopier,
        ) => new DuplicateTrip(r, d, tx, ids, c, f, p),
        deps: [
          TripRepository,
          TripDependents,
          TransactionRunner,
          IdGenerator,
          Clock,
          FileStorage,
          LegacyPayloadCopier,
        ],
      },
      {
        provide: ImportTrip,
        useFactory: (r: TripRepository) => new ImportTrip(r),
        deps: [TripRepository],
      },
      { provide: LocateTrip, useFactory: () => new DeviceLocateTrip() },
      {
        provide: GetMemberPersonalDataQuery,
        useFactory: (r: TripRepository) => new GetMemberPersonalDataQuery(r),
        deps: [TripRepository],
      },
      {
        provide: ListTripsQuery,
        useFactory: (r: TripRepository) => new ListTripsQuery(r),
        deps: [TripRepository],
      },
      {
        provide: ListTripSummariesQuery,
        useFactory: (r: TripRepository) => new ListTripSummariesQuery(r),
        deps: [TripRepository],
      },
      {
        provide: GetTripQuery,
        useFactory: (r: TripRepository) => new GetTripQuery(r),
        deps: [TripRepository],
      },
      {
        provide: SetTripCover,
        useFactory: (
          r: TripRepository,
          f: FileStorage,
          c: ImageCompressor,
          ids: IdGenerator,
          clock: Clock,
          tx: TransactionRunner,
        ) => new SetTripCover(r, f, c, ids, clock, tx),
        deps: [TripRepository, FileStorage, ImageCompressor, IdGenerator, Clock, TransactionRunner],
      },
      {
        provide: GetTripCoverQuery,
        useFactory: (f: FileStorage, r: TripRepository) => new GetTripCoverQuery(f, r),
        deps: [FileStorage, TripRepository],
      },
      {
        provide: RenameLinkedMembers,
        useFactory: (r: TripRepository, c: Clock, u: UploadedTrips | null) =>
          new RenameLinkedMembers(r, c, u),
        deps: [TripRepository, Clock, [new Optional(), UploadedTrips]],
      },
    ]),
  );
}
