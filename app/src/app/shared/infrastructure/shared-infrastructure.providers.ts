import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ActivityLog } from '../kernel/application/activity-log';
import { Clock } from '../kernel/application/clock';
import { IdGenerator } from '../kernel/application/id-generator';
import { LocalDataEraser } from '../kernel/application/local-data-eraser';
import { LocalStoreStatus } from '../kernel/application/local-store-status';
import { TransactionRunner } from '../kernel/application/transaction-runner';
import { TripScopedDataEraser } from '../kernel/application/trip-scoped-data-eraser';
import { CryptoIdGenerator } from './crypto-id-generator';
import { DataPortabilityDbTables } from './db/data-portability-tables';
import { DexieActivityLog } from './db/dexie-activity-log';
import { DexieLocalDataEraser } from './db/dexie-local-data-eraser';
import { DexieLocalStoreStatus } from './db/dexie-local-store-status';
import { DexieTransactionRunner } from './db/dexie-transaction-runner';
import { DexieTripScopedDataEraser } from './db/dexie-trip-scoped-data-eraser';
import { PlanningDbTables } from './db/planning-tables';
import { ProfileDbTables } from './db/profile-tables';
import { TravelerDb } from './db/traveler-db';
import { TripsDbTables } from './db/trips-tables';
import { SystemClock } from './system-clock';

/** Composición de los puertos transversales del kernel (hexagonal-architecture §6). */
export function provideSharedInfrastructure(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: CryptoIdGenerator },
    // Una sola conexión IndexedDB para toda la app (ADR-009); cada feature recibe solo sus tablas (m11).
    { provide: TravelerDb, useFactory: () => new TravelerDb() },
    { provide: ProfileDbTables, useExisting: TravelerDb },
    { provide: TripsDbTables, useExisting: TravelerDb },
    { provide: PlanningDbTables, useExisting: TravelerDb },
    { provide: DataPortabilityDbTables, useExisting: TravelerDb },
    { provide: TransactionRunner, useClass: DexieTransactionRunner },
    { provide: LocalStoreStatus, useClass: DexieLocalStoreStatus },
    { provide: TripScopedDataEraser, useClass: DexieTripScopedDataEraser },
    { provide: LocalDataEraser, useClass: DexieLocalDataEraser },
    { provide: ActivityLog, useClass: DexieActivityLog },
  ]);
}
