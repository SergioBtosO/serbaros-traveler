import type { Instant } from '@/shared/kernel/domain/time';
import type { TravelerProfileRepository } from '../application/traveler-profile-repository';
import type { TravelerId, TravelerProfile } from '../domain/traveler-profile';

export const SAMPLE_PROFILE: TravelerProfile = {
  id: '00000000-0000-4000-8000-000000000001' as TravelerId,
  name: 'Viajera de prueba',
  createdAt: '2026-11-25T10:00:00.000Z' as Instant,
  seenNotifications: ['start_t1_2026-12-01'],
};

/** Un repositorio limpio y la forma de abrir otro sobre el mismo almacenamiento. */
export interface ProfileRepositoryFixture {
  readonly repository: TravelerProfileRepository;
  readonly reopen: () => TravelerProfileRepository;
}

/**
 * Test de contrato de TravelerProfileRepository: lo pasan el doble en memoria y el adaptador
 * Dexie (con fake-indexeddb); en V2 lo pasará el adaptador de la API.
 */
export function travelerProfileRepositoryContract(
  name: string,
  create: () => Promise<ProfileRepositoryFixture>,
): void {
  describe(`TravelerProfileRepository · contrato · ${name}`, () => {
    it('sin perfil devuelve null', async () => {
      const { repository } = await create();
      expect(await repository.get()).toBeNull();
    });

    it('lo guardado se lee de vuelta, también desde otra instancia', async () => {
      const { repository, reopen } = await create();
      await repository.save(SAMPLE_PROFILE);
      expect(await repository.get()).toEqual(SAMPLE_PROFILE);
      expect(await reopen().get()).toEqual(SAMPLE_PROFILE);
    });

    it('guardar de nuevo sustituye el perfil (uno por dispositivo)', async () => {
      const { repository } = await create();
      const renamed = { ...SAMPLE_PROFILE, name: 'Otro nombre', seenNotifications: [] };
      await repository.save(SAMPLE_PROFILE);
      await repository.save(renamed);
      expect(await repository.get()).toEqual(renamed);
    });

    it('delete borra el perfil y es idempotente', async () => {
      const { repository, reopen } = await create();
      await repository.save(SAMPLE_PROFILE);
      await repository.delete();
      await repository.delete();
      expect(await reopen().get()).toBeNull();
    });
  });
}
