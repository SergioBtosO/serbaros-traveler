import { Injectable, inject } from '@angular/core';
import { GetProfileQuery, MarkNotificationsSeen } from '@/features/profile/public-api';
import { SeenNotificationsStore } from '../application/notification-ports';

/**
 * Adaptador ACL (hexagonal-architecture §4): las notificaciones vistas viven en el perfil del Viajero
 * (C1, RN-67). Solo usa la public-api de profile (DR-07).
 */
@Injectable()
export class ProfileSeenNotificationsStore extends SeenNotificationsStore {
  private readonly getProfile = inject(GetProfileQuery);
  private readonly markNotificationsSeen = inject(MarkNotificationsSeen);

  async seen(): Promise<ReadonlySet<string>> {
    const profile = await this.getProfile.execute();
    return new Set(profile?.seenNotifications ?? []);
  }

  async markSeen(pendingKeys: readonly string[]): Promise<void> {
    await this.markNotificationsSeen.execute(pendingKeys);
  }
}
