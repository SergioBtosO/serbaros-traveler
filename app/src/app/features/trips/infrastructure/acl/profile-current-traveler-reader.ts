import { Injectable, inject } from '@angular/core';
import { GetProfileQuery } from '@/features/profile/public-api';
import type { TravelerProfileId } from '@/shared/kernel/domain/ids';
import {
  CurrentTravelerReader,
  type CurrentTraveler,
} from '../../application/current-traveler-reader';

/** Adaptador ACL de trips sobre la public-api de profile (DR-07, hexagonal §4). */
@Injectable()
export class ProfileCurrentTravelerReader extends CurrentTravelerReader {
  private readonly getProfile = inject(GetProfileQuery);

  async current(): Promise<CurrentTraveler | null> {
    const profile = await this.getProfile.execute();
    // TravelerId (profile) y TravelerProfileId (kernel) son el mismo UUID con la misma marca.
    return profile ? { id: profile.id as string as TravelerProfileId, name: profile.name } : null;
  }
}
