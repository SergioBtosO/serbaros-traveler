import { deviceOnly, type ProviderDecorator } from '@/shared/infrastructure/provider-decorator';
import {
  type EnvironmentProviders,
  makeEnvironmentProviders,
  Optional,
  provideEnvironmentInitializer,
} from '@angular/core';
import { GetTripPresenceQuery, GetTripQuery } from '@/features/trips/public-api';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import {
  RouteApprovalCommands,
  RouteApprovalReader,
} from '@/shared/kernel/application/approval-gate';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import {
  ApproveBookingGate,
  CycleBookingStatus,
  DeleteBookingItem,
  GetBookingReceipt,
  ReopenBookingGate,
  SaveBookingItem,
  SetGateCheck,
  SyncRouteBookings,
  UpdateChecklist,
} from './application/booking.use-cases';
import { CreateBookingExpense } from './application/create-booking-expense.use-case';
import {
  BookingGateRepository,
  BookingItemRepository,
  BookingRouteReader,
  BookingTripReader,
} from './application/booking-ports';
import { GetBookingSummariesQuery } from './application/booking-summaries.query';
import {
  GetBookingsOverviewQuery,
  RepositoryRemoveTripBookings,
  WorkspaceBookingSummariesQuery,
  WorkspaceCopyTripBookings,
  WorkspaceHasMemberBookingsQuery,
  WorkspaceInvalidateRouteApproval,
  WorkspaceScheduleBookingItemsQuery,
} from './application/bookings.queries';
import { BookingsWorkspace } from './application/bookings-workspace';
import { InvalidateRouteApproval } from './application/invalidate-route-approval.use-case';
import {
  BookingsRouteApprovalCommands,
  BookingsRouteApprovalReader,
} from './application/route-approval';
import { LegacyBookingPayloadReader } from './application/legacy-booking-payload-reader';
import { HasMemberBookingsQuery } from './application/member-booking-references.query';
import { ListScheduleBookingItemsQuery } from './application/schedule-booking-items.query';
import { CopyTripBookings, RemoveTripBookings } from './application/trip-bookings.use-cases';
import {
  ListTripExpensesQuery,
  WorkspaceListTripExpensesQuery,
} from './application/trip-expenses.query';
import { PendingPayloadBookingReader } from './infrastructure/acl/pending-payload-booking-reader';
import { PlanningBookingRouteReader } from './infrastructure/acl/planning-booking-route-reader';
import { TripsBookingTripReader } from './infrastructure/acl/trips-booking-trip-reader';
import {
  DexieBookingGateRepository,
  DexieBookingItemRepository,
} from './infrastructure/dexie/dexie-booking-repositories';
import { subscribeBookingsToAgendaRouteChanged } from './infrastructure/events/agenda-route-changed.subscriber';
import { ExportTripBookings, RestoreTripBookings } from './application/trip-bookings-portability';
import {
  RepositoryExportTripBookings,
  RepositoryRestoreTripBookings,
} from './infrastructure/dexie/dexie-trip-bookings-portability';

type W = BookingsWorkspace;

/**
 * Composición DI de bookings (TV1-031/032). Va en el inyector diferido del shell (ADR-023). Los
 * contratos del arranque de S05 (`GetBookingSummariesQuery`, `ListScheduleBookingItemsQuery`,
 * `HasMemberBookingsQuery`, cascadas e `InvalidateRouteApproval`) ya tienen implementación real.
 * `GetTripPresenceQuery` de trips se compone aquí sobre su `GetTripQuery` público.
 */
export function provideBookingsFeature(
  decorate: ProviderDecorator = deviceOnly,
): EnvironmentProviders {
  return makeEnvironmentProviders(
    decorate([
      { provide: BookingGateRepository, useClass: DexieBookingGateRepository },
      { provide: BookingItemRepository, useClass: DexieBookingItemRepository },
      { provide: LegacyBookingPayloadReader, useClass: PendingPayloadBookingReader },
      { provide: BookingRouteReader, useClass: PlanningBookingRouteReader },
      { provide: BookingTripReader, useClass: TripsBookingTripReader },
      {
        provide: GetTripPresenceQuery,
        useFactory: (q: GetTripQuery) => new GetTripPresenceQuery(q),
        deps: [GetTripQuery],
      },
      {
        provide: BookingsWorkspace,
        useFactory: (
          g: BookingGateRepository,
          i: BookingItemRepository,
          l: LegacyBookingPayloadReader,
          tx: TransactionRunner,
          clock: Clock,
          log: ActivityLog | null,
          files: FileStorage | null,
        ) => new BookingsWorkspace(g, i, l, tx, clock, log ?? undefined, files),
        deps: [
          BookingGateRepository,
          BookingItemRepository,
          LegacyBookingPayloadReader,
          TransactionRunner,
          Clock,
          // Opcional: las lecturas no la necesitan; sin bitácora, el workspace usa NoActivityLog.
          [new Optional(), ActivityLog],
          [new Optional(), FileStorage],
        ],
      },
      {
        provide: GetBookingsOverviewQuery,
        useFactory: (w: W, r: BookingRouteReader, t: BookingTripReader) =>
          new GetBookingsOverviewQuery(w, r, t),
        deps: [BookingsWorkspace, BookingRouteReader, BookingTripReader],
      },
      {
        provide: SetGateCheck,
        useFactory: (w: W) => new SetGateCheck(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: ReopenBookingGate,
        useFactory: (w: W) => new ReopenBookingGate(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: ApproveBookingGate,
        useFactory: (
          w: W,
          r: BookingRouteReader,
          t: BookingTripReader,
          ids: IdGenerator,
          c: Clock,
        ) => new ApproveBookingGate(w, r, t, ids, c),
        deps: [BookingsWorkspace, BookingRouteReader, BookingTripReader, IdGenerator, Clock],
      },
      {
        provide: SyncRouteBookings,
        useFactory: (
          w: W,
          r: BookingRouteReader,
          t: BookingTripReader,
          ids: IdGenerator,
          c: Clock,
        ) => new SyncRouteBookings(w, r, t, ids, c),
        deps: [BookingsWorkspace, BookingRouteReader, BookingTripReader, IdGenerator, Clock],
      },
      {
        provide: UpdateChecklist,
        useFactory: (w: W, ids: IdGenerator) => new UpdateChecklist(w, ids),
        deps: [BookingsWorkspace, IdGenerator],
      },
      {
        provide: SaveBookingItem,
        useFactory: (
          w: W,
          t: BookingTripReader,
          ids: IdGenerator,
          c: Clock,
          r: ExchangeRateProvider | null,
        ) => new SaveBookingItem(w, t, ids, c, r),
        deps: [
          BookingsWorkspace,
          BookingTripReader,
          IdGenerator,
          Clock,
          [new Optional(), ExchangeRateProvider],
        ],
      },
      {
        provide: CycleBookingStatus,
        useFactory: (
          w: W,
          r: ExchangeRateProvider | null,
          trips: BookingTripReader,
          routes: BookingRouteReader,
        ) => new CycleBookingStatus(w, r, { trips, routes }),
        deps: [
          BookingsWorkspace,
          [new Optional(), ExchangeRateProvider],
          BookingTripReader,
          BookingRouteReader,
        ],
      },
      {
        provide: DeleteBookingItem,
        useFactory: (w: W) => new DeleteBookingItem(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: CreateBookingExpense,
        useFactory: (s: SaveBookingItem) => new CreateBookingExpense(s),
        deps: [SaveBookingItem],
      },
      {
        provide: GetBookingReceipt,
        useFactory: (f: FileStorage) => new GetBookingReceipt(f),
        deps: [FileStorage],
      },
      {
        provide: GetBookingSummariesQuery,
        useFactory: (w: W) => new WorkspaceBookingSummariesQuery(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: ListScheduleBookingItemsQuery,
        useFactory: (w: W) => new WorkspaceScheduleBookingItemsQuery(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: ListTripExpensesQuery,
        useFactory: (w: W, r: BookingRouteReader, t: BookingTripReader) =>
          new WorkspaceListTripExpensesQuery(w, r, t),
        deps: [BookingsWorkspace, BookingRouteReader, BookingTripReader],
      },
      {
        provide: HasMemberBookingsQuery,
        useFactory: (w: W) => new WorkspaceHasMemberBookingsQuery(w),
        deps: [BookingsWorkspace],
      },
      {
        provide: CopyTripBookings,
        useFactory: (
          w: W,
          g: BookingGateRepository,
          i: BookingItemRepository,
          ids: IdGenerator,
          f: FileStorage | null,
        ) => new WorkspaceCopyTripBookings(w, g, i, ids, f),
        deps: [
          BookingsWorkspace,
          BookingGateRepository,
          BookingItemRepository,
          IdGenerator,
          [new Optional(), FileStorage],
        ],
      },
      {
        provide: RemoveTripBookings,
        useFactory: (g: BookingGateRepository, i: BookingItemRepository) =>
          new RepositoryRemoveTripBookings(g, i),
        deps: [BookingGateRepository, BookingItemRepository],
      },
      // D-70: la puerta de Reservas, leída y accionada desde Agenda y Balance con la misma regla.
      {
        provide: RouteApprovalReader,
        useFactory: (o: GetBookingsOverviewQuery) => new BookingsRouteApprovalReader(o),
        deps: [GetBookingsOverviewQuery],
      },
      {
        provide: RouteApprovalCommands,
        useFactory: (s: SetGateCheck, a: ApproveBookingGate) =>
          new BookingsRouteApprovalCommands(s, a),
        deps: [SetGateCheck, ApproveBookingGate],
      },
      {
        provide: InvalidateRouteApproval,
        useFactory: (w: W) => new WorkspaceInvalidateRouteApproval(w),
        deps: [BookingsWorkspace],
      },
      { provide: ExportTripBookings, useClass: RepositoryExportTripBookings },
      { provide: RestoreTripBookings, useClass: RepositoryRestoreTripBookings },
      provideEnvironmentInitializer(subscribeBookingsToAgendaRouteChanged),
    ]),
  );
}
