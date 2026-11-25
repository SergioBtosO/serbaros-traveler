import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { Clock } from '../kernel/application/clock';
import { IdGenerator } from '../kernel/application/id-generator';
import { CryptoIdGenerator } from './crypto-id-generator';
import { SystemClock } from './system-clock';

/** Composición de los puertos transversales del kernel (hexagonal-architecture §6). */
export function provideSharedInfrastructure(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: CryptoIdGenerator },
  ]);
}
