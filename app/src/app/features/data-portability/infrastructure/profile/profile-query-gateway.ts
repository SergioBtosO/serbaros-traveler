import { Injectable, inject } from '@angular/core';
import { GetProfileQuery } from '@/features/profile/public-api';
import { ProfileGateway } from '../../application/profile-gateway';
import type { PortableProfile } from '../../domain/portable-trip';

/** Adaptador ACL de `ProfileGateway` sobre la public-api de profile (solo lectura). */
@Injectable()
export class ProfileQueryGateway extends ProfileGateway {
  private readonly getProfile = inject(GetProfileQuery);

  async current(): Promise<PortableProfile | null> {
    const profile = await this.getProfile.execute();
    return profile
      ? {
          id: profile.id,
          name: profile.name,
          createdAt: profile.createdAt,
          seenNotifications: [...profile.seenNotifications],
        }
      : null;
  }
}
