import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { LinkedMemberRenamer } from './application/linked-member-renamer';
import { RenameTraveler } from './application/rename-traveler.use-case';
import { TravelerProfileRepository } from './application/traveler-profile-repository';
import { TripsLinkedMemberRenamer } from './infrastructure/acl/trips-linked-member-renamer';

/**
 * Integración de profile dentro del shell (RN-65, ADR-023): enlaza `LinkedMemberRenamer` con
 * `trips/public-api.ts` en el inyector diferido del shell, sin arrastrar `trips` al bundle inicial.
 */
export function provideProfileShellIntegration(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: LinkedMemberRenamer, useClass: TripsLinkedMemberRenamer },
    {
      provide: RenameTraveler,
      useFactory: (r: TravelerProfileRepository, l: LinkedMemberRenamer, tx: TransactionRunner) =>
        new RenameTraveler(r, l, tx),
      deps: [TravelerProfileRepository, LinkedMemberRenamer, TransactionRunner],
    },
  ]);
}
