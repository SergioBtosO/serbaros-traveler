import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { InMemoryTravelerProfileRepository } from '../testing/in-memory-traveler-profile-repository';
import { SAMPLE_PROFILE } from '../testing/traveler-profile-repository.contract';
import { GetProfileQuery } from './get-profile.query';
import { MarkNotificationsSeen } from './mark-notifications-seen.use-case';
import { RenameTraveler } from './rename-traveler.use-case';
import { SignOut } from './sign-out.use-case';
import { StartAsTraveler } from './start-as-traveler.use-case';

function start(repo = new InMemoryTravelerProfileRepository()) {
  return {
    repo,
    useCase: new StartAsTraveler(repo, new SequentialIdGenerator(), new FixedClock()),
  };
}

describe('Casos de uso del perfil', () => {
  describe('StartAsTraveler (J01)', () => {
    it('crea y guarda el perfil con id, nombre y fecha de alta', async () => {
      const { repo, useCase } = start();
      const result = await useCase.execute('  Ana ');
      expect(result).toEqual({
        ok: true,
        value: {
          id: '00000000-0000-4000-8000-000000000001',
          name: 'Ana',
          createdAt: '2026-11-25T10:00:00.000Z',
          seenNotifications: [],
        },
      });
      expect(repo.profile?.name).toBe('Ana');
    });

    it('no crea nada con un nombre vacío', async () => {
      const { repo, useCase } = start();
      const result = await useCase.execute('');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('TRAVELER_NAME_REQUIRED');
      expect(repo.profile).toBeNull();
    });

    it('no sustituye un perfil existente', async () => {
      const { useCase } = start(new InMemoryTravelerProfileRepository(SAMPLE_PROFILE));
      const result = await useCase.execute('Otra');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('TRAVELER_ALREADY_STARTED');
    });

    it('informa si no se pudo guardar', async () => {
      const { useCase } = start(new InMemoryTravelerProfileRepository(null, true));
      const result = await useCase.execute('Ana');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('PROFILE_NOT_PERSISTED');
    });
  });

  describe('RenameTraveler (RN-65)', () => {
    it('renombra y guarda', async () => {
      const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
      const result = await new RenameTraveler(repo).execute('Bea');
      expect(result.ok).toBe(true);
      expect(repo.profile?.name).toBe('Bea');
      expect(repo.profile?.id).toBe(SAMPLE_PROFILE.id);
    });

    it('sin perfil devuelve TRAVELER_NOT_STARTED', async () => {
      const result = await new RenameTraveler(new InMemoryTravelerProfileRepository()).execute(
        'Bea',
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('TRAVELER_NOT_STARTED');
    });

    it('con un nombre no válido no guarda', async () => {
      const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
      expect((await new RenameTraveler(repo).execute('  ')).ok).toBe(false);
      expect(repo.profile).toEqual(SAMPLE_PROFILE);
    });
  });

  describe('SignOut (D-20)', () => {
    it('borra solo el perfil', async () => {
      const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
      expect(await new SignOut(repo).execute()).toEqual({ ok: true, value: undefined });
      expect(await new GetProfileQuery(repo).execute()).toBeNull();
    });

    it('informa si no se pudo borrar', async () => {
      const result = await new SignOut(
        new InMemoryTravelerProfileRepository(SAMPLE_PROFILE, true),
      ).execute();
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('PROFILE_NOT_PERSISTED');
    });
  });

  describe('MarkNotificationsSeen (RN-67)', () => {
    it('guarda las claves pendientes como vistas', async () => {
      const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
      await new MarkNotificationsSeen(repo).execute(['pend_t1_2']);
      expect(repo.profile?.seenNotifications).toEqual(['pend_t1_2']);
    });

    it('sin perfil devuelve TRAVELER_NOT_STARTED', async () => {
      const result = await new MarkNotificationsSeen(
        new InMemoryTravelerProfileRepository(),
      ).execute([]);
      expect(result.ok).toBe(false);
    });
  });

  describe('Fallos de lectura de IndexedDB (segunda opinión S02, M2)', () => {
    const unreadable = () => new InMemoryTravelerProfileRepository(SAMPLE_PROFILE, false, true);

    it('StartAsTraveler devuelve PROFILE_UNAVAILABLE en vez de rechazar', async () => {
      const result = await new StartAsTraveler(
        unreadable(),
        new SequentialIdGenerator(),
        new FixedClock(),
      ).execute('Ana');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('PROFILE_UNAVAILABLE');
    });

    it('RenameTraveler devuelve PROFILE_UNAVAILABLE', async () => {
      const result = await new RenameTraveler(unreadable()).execute('Bea');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('PROFILE_UNAVAILABLE');
    });

    it('MarkNotificationsSeen devuelve PROFILE_UNAVAILABLE', async () => {
      const result = await new MarkNotificationsSeen(unreadable()).execute(['a']);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('PROFILE_UNAVAILABLE');
    });
  });
});
