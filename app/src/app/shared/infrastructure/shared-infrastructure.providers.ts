import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ActivityLog } from '../kernel/application/activity-log';
import { Clock } from '../kernel/application/clock';
import { DomainEventPublisher } from '../kernel/application/domain-event-publisher';
import { FileStorage } from '../kernel/application/file-storage';
import { IdGenerator } from '../kernel/application/id-generator';
import { ImageCompressor } from '../kernel/application/image-compressor';
import { LocalDataEraser } from '../kernel/application/local-data-eraser';
import { LocalStoreStatus } from '../kernel/application/local-store-status';
import { TransactionRunner } from '../kernel/application/transaction-runner';
import { TripAccesses } from '../kernel/application/trip-accesses';
import { TripScopedDataEraser } from '../kernel/application/trip-scoped-data-eraser';
import { UploadedTrips } from '../kernel/application/uploaded-trips';
import { CryptoIdGenerator } from './crypto-id-generator';
import { AccountCopy } from '../kernel/application/account-copy';
import { AccountCopyDb } from './db/account-copy-db';
import { AccountMarksDb } from './db/account-marks-db';
import { DexieAccountCopy } from './db/dexie-account-copy';
import { AgendaDbTables } from './db/agenda-tables';
import { BookingsDbTables } from './db/bookings-tables';
import { FinanceDbTables } from './db/finance-tables';
import { DataPortabilityDbTables } from './db/data-portability-tables';
import { DexieActivityLog } from './db/dexie-activity-log';
import { DexieLocalDataEraser } from './db/dexie-local-data-eraser';
import { DexieLocalStoreStatus } from './db/dexie-local-store-status';
import { DexieTransactionRunner } from './db/dexie-transaction-runner';
import { DexieTripScopedDataEraser } from './db/dexie-trip-scoped-data-eraser';
import { DexieUploadedTrips } from './db/dexie-uploaded-trips';
import { FilesDbTables } from './db/files-tables';
import { PlanningDbTables } from './db/planning-tables';
import { AccountMarksTables, ProfileDbTables } from './db/profile-tables';
import { TravelerDb } from './db/traveler-db';
import { TripsDbTables } from './db/trips-tables';
import { CanvasImageCompressor } from './files/canvas-image-compressor';
import { IndexedDbFileStorage } from './files/indexed-db-file-storage';
import { InProcessEventPublisher } from './in-process-event-publisher';
import { SystemClock } from './system-clock';

/** Composición de los puertos transversales del kernel (hexagonal-architecture §6). */
export function provideSharedInfrastructure(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: CryptoIdGenerator },
    { provide: TripAccesses, useFactory: () => new TripAccesses() },
    // Una sola conexión IndexedDB para toda la app (ADR-009); cada feature recibe solo sus tablas (m11).
    { provide: TravelerDb, useFactory: () => new TravelerDb() },
    { provide: ProfileDbTables, useExisting: TravelerDb },
    { provide: TripsDbTables, useExisting: TravelerDb },
    { provide: PlanningDbTables, useExisting: TravelerDb },
    { provide: DataPortabilityDbTables, useExisting: TravelerDb },
    { provide: BookingsDbTables, useExisting: TravelerDb },
    { provide: AgendaDbTables, useExisting: TravelerDb },
    { provide: FinanceDbTables, useExisting: TravelerDb },
    { provide: FilesDbTables, useExisting: TravelerDb },
    { provide: AccountMarksTables, useFactory: () => new AccountMarksDb() },
    {
      provide: UploadedTrips,
      useFactory: (db: TravelerDb, clock: Clock) => new DexieUploadedTrips(db, clock),
      deps: [TravelerDb, Clock],
    },
    { provide: AccountCopy, useFactory: () => new DexieAccountCopy(new AccountCopyDb()) },
    // Una sola instancia en la raíz: los suscriptores de cualquier inyector oyen lo que publica planning.
    { provide: DomainEventPublisher, useClass: InProcessEventPublisher },
    // Adjuntos (ADR-017, TV1-034): binarios en la tabla `files`; compresión con canvas en el navegador.
    { provide: FileStorage, useClass: IndexedDbFileStorage },
    { provide: ImageCompressor, useClass: CanvasImageCompressor },
    { provide: TransactionRunner, useClass: DexieTransactionRunner },
    { provide: LocalStoreStatus, useClass: DexieLocalStoreStatus },
    { provide: TripScopedDataEraser, useClass: DexieTripScopedDataEraser },
    { provide: LocalDataEraser, useClass: DexieLocalDataEraser },
    { provide: ActivityLog, useClass: DexieActivityLog },
  ]);
}
