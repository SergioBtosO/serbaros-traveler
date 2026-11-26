import { Injectable, inject } from '@angular/core';
import { RenameLinkedMembers } from '@/features/trips/public-api';
import type { TravelerProfileId } from '@/shared/kernel/domain/ids';
import { LinkedMemberRenamer } from '../../application/linked-member-renamer';

/** Adaptador ACL de `LinkedMemberRenamer` sobre `trips/public-api.ts` (RN-65, DR-07). */
@Injectable()
export class TripsLinkedMemberRenamer extends LinkedMemberRenamer {
  private readonly renameLinked = inject(RenameLinkedMembers);

  async renameForProfile(profileId: TravelerProfileId, name: string): Promise<void> {
    await this.renameLinked.execute(profileId, name);
  }
}
