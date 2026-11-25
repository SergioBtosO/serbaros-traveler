import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '../kernel/application/clock';
import { IdGenerator } from '../kernel/application/id-generator';
import { CryptoIdGenerator } from './crypto-id-generator';
import { TravelerDb } from './db/traveler-db';
import { SystemClock } from './system-clock';

/** Composición de los puertos transversales del kernel (hexagonal-architecture §6). */
export function provideSharedInfrastructure(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: CryptoIdGenerator },
    // Una sola conexión IndexedDB para toda la app (ADR-009).
    { provide: TravelerDb, useFactory: () => new TravelerDb() },
  ]);
}
