import { InMemoryTravelerProfileRepository } from '../testing/in-memory-traveler-profile-repository';
import { SAMPLE_PROFILE } from '../testing/traveler-profile-repository.contract';
import { InvalidProfileError, RestoreTravelerProfile } from './restore-traveler-profile.use-case';

describe('RestoreTravelerProfile (m9)', () => {
  it('guarda el perfil del respaldo y sustituye al actual', async () => {
    const repo = new InMemoryTravelerProfileRepository();
    await repo.save({ ...SAMPLE_PROFILE, name: 'Otro' });
    await new RestoreTravelerProfile(repo).execute({ ...SAMPLE_PROFILE, name: '  Ana  ' });
    expect(await repo.get()).toEqual({ ...SAMPLE_PROFILE, name: 'Ana' });
  });

  it('lanza con un perfil no válido (para deshacer la transacción) y no escribe', async () => {
    const repo = new InMemoryTravelerProfileRepository();
    const restore = new RestoreTravelerProfile(repo);
    await expect(restore.execute({ ...SAMPLE_PROFILE, id: 'vjr_1' })).rejects.toBeInstanceOf(
      InvalidProfileError,
    );
    await expect(restore.execute({ ...SAMPLE_PROFILE, name: ' ' })).rejects.toThrow(
      'TRAVELER_NAME_REQUIRED',
    );
    await expect(restore.execute({ ...SAMPLE_PROFILE, createdAt: 'ayer' })).rejects.toThrow(
      'PROFILE_CREATED_AT_INVALID',
    );
    expect(await repo.get()).toBeNull();
  });
});
