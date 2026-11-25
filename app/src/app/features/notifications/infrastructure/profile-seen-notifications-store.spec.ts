import { TestBed } from '@angular/core/testing';
import {
  GetProfileQuery,
  MarkNotificationsSeen,
  type TravelerProfile,
} from '@/features/profile/public-api';
import { ok } from '@/shared/kernel/domain/result';
import type { Instant } from '@/shared/kernel/domain/time';
import { ProfileSeenNotificationsStore } from './profile-seen-notifications-store';

function makeProfile(seenNotifications: readonly string[] = []): TravelerProfile {
  return {
    id: '11111111-1111-4111-8111-111111111111' as TravelerProfile['id'],
    name: 'Viajera ACL',
    createdAt: '2026-11-25T10:00:00.000Z' as Instant,
    seenNotifications,
  };
}

function setup(initial: TravelerProfile | null) {
  let current = initial;
  const markedCalls: (readonly string[])[] = [];
  TestBed.configureTestingModule({
    providers: [
      {
        provide: GetProfileQuery,
        useValue: { execute: async () => current } satisfies Pick<GetProfileQuery, 'execute'>,
      },
      {
        provide: MarkNotificationsSeen,
        useValue: {
          execute: async (keys: readonly string[]) => {
            markedCalls.push(keys);
            if (!current) {
              return {
                ok: false,
                error: { code: 'TRAVELER_NOT_STARTED', message: '' },
              } as Awaited<ReturnType<MarkNotificationsSeen['execute']>>;
            }
            current = { ...current, seenNotifications: [...new Set(keys)] };
            return ok(current);
          },
        } satisfies Pick<MarkNotificationsSeen, 'execute'>,
      },
      ProfileSeenNotificationsStore,
    ],
  });
  return { acl: TestBed.inject(ProfileSeenNotificationsStore), markedCalls };
}

describe('ProfileSeenNotificationsStore (ACL, m8)', () => {
  it('sin perfil devuelve un conjunto vacío', async () => {
    const { acl } = setup(null);
    expect(await acl.seen()).toEqual(new Set());
  });

  it('lee las claves vistas del perfil y marca las nuevas mediante MarkNotificationsSeen', async () => {
    const { acl, markedCalls } = setup(makeProfile(['start_t1_2026-12-01']));
    expect(await acl.seen()).toEqual(new Set(['start_t1_2026-12-01']));

    await acl.markSeen(['pend_t1_3', 'nohome_t2_1']);
    expect(markedCalls).toEqual([['pend_t1_3', 'nohome_t2_1']]);
    expect(await acl.seen()).toEqual(new Set(['pend_t1_3', 'nohome_t2_1']));
  });
});
