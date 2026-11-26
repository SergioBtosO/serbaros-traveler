import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { renameTraveler, type TravelerProfile } from '../domain/traveler-profile';
import { NoopLinkedMemberRenamer, type LinkedMemberRenamer } from './linked-member-renamer';
import { PROFILE_ERRORS } from './profile-errors';
import type { TravelerProfileRepository } from './traveler-profile-repository';

/**
 * Comando RenameTraveler (RN-65). Renombra el perfil y propaga el nuevo nombre a las fichas de
 * integrante con ese `travelerProfileId` en todos los viajes mediante `LinkedMemberRenamer`, dentro
 * de una misma transacción (`TransactionRunner`).
 */
export class RenameTraveler {
  constructor(
    private readonly profiles: TravelerProfileRepository,
    private readonly linkedMembers: LinkedMemberRenamer = new NoopLinkedMemberRenamer(),
    private readonly tx: TransactionRunner = { run: (work) => work() },
  ) {}

  async execute(name: string): Promise<Result<TravelerProfile, DomainError>> {
    let current: TravelerProfile | null;
    try {
      current = await this.profiles.get();
    } catch (cause) {
      return err(PROFILE_ERRORS.unavailable(cause));
    }
    if (!current) return err(PROFILE_ERRORS.notStarted());
    const renamed = renameTraveler(current, name);
    if (!renamed.ok) return renamed;
    try {
      await this.tx.run(async () => {
        await this.profiles.save(renamed.value);
        await this.linkedMembers.renameForProfile(renamed.value.id, renamed.value.name);
      });
    } catch (cause) {
      if (cause instanceof ConcurrencyConflictError) return err(PROFILE_ERRORS.conflict());
      return err(PROFILE_ERRORS.notPersisted(cause));
    }
    return ok(renamed.value);
  }
}
