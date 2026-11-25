import { Injectable, inject } from '@angular/core';
import { GetProfileQuery } from '@/features/profile/public-api';
import { TravelerNameSource } from '../application/traveler-name-source';

/** Adaptador ACL de reporting sobre la public-api de profile (DR-07). */
@Injectable()
export class ProfileTravelerNameSource extends TravelerNameSource {
  private readonly getProfile = inject(GetProfileQuery);

  async currentName(): Promise<string | null> {
    const profile = await this.getProfile.execute();
    return profile?.name ?? null;
  }
}
