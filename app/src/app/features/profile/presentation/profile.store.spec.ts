import { TestBed } from '@angular/core/testing';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { RenameTraveler } from '../application/rename-traveler.use-case';
import { TravelerProfileRepository } from '../application/traveler-profile-repository';
import { provideProfileFeature } from '../profile.providers';
import { InMemoryTravelerProfileRepository } from '../testing/in-memory-traveler-profile-repository';
import { SAMPLE_PROFILE } from '../testing/traveler-profile-repository.contract';
import { ProfileStore } from './profile.store';

function setup(repository: InMemoryTravelerProfileRepository) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideProfileFeature(),
      { provide: TravelerProfileRepository, useValue: repository },
      { provide: Clock, useClass: FixedClock },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
    ],
  });
  return TestBed.inject(ProfileStore);
}

describe('ProfileStore (m4, m8)', () => {
  it('calcula dos iniciales y «V» si no hay perfil', async () => {
    const store = setup(new InMemoryTravelerProfileRepository(SAMPLE_PROFILE));
    expect(store.initial()).toBe('V');
    await store.load();
    expect(store.initial()).toBe('VD');
  });

  it('load() trata un fallo de lectura como sin perfil sin lanzar excepción', async () => {
    const store = setup(new InMemoryTravelerProfileRepository(null, false, true));
    await expect(store.load()).resolves.toBeNull();
    expect(store.hasProfile()).toBe(false);
  });

  it('load() no guarda un fallo de lectura: la siguiente llamada vuelve a leer', async () => {
    const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE, false, true);
    const store = setup(repo);
    await expect(store.load()).resolves.toBeNull();

    repo.failReads = false;
    await expect(store.load()).resolves.toEqual(SAMPLE_PROFILE);
    expect(store.hasProfile()).toBe(true);
  });

  it('reload() ve un Viajero creado después de la primera lectura (otra pestaña)', async () => {
    const repo = new InMemoryTravelerProfileRepository(null);
    const store = setup(repo);
    await expect(store.load()).resolves.toBeNull();

    repo.profile = SAMPLE_PROFILE;
    await expect(store.load()).resolves.toBeNull();
    await expect(store.reload()).resolves.toEqual(SAMPLE_PROFILE);
    expect(store.profile()?.name).toBe(SAMPLE_PROFILE.name);
  });

  it('start(), rename() y signOut() propagan los errores sin corromper la señal', async () => {
    const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE, true, false);
    const store = setup(repo);
    await store.load();

    const renameResult = await store.rename('Nuevo Nombre', new RenameTraveler(repo));
    expect(renameResult.ok).toBe(false);
    if (!renameResult.ok) expect(renameResult.error.code).toBe('PROFILE_NOT_PERSISTED');
    expect(store.profile()?.name).toBe(SAMPLE_PROFILE.name);

    const signOutResult = await store.signOut();
    expect(signOutResult.ok).toBe(false);
    expect(store.hasProfile()).toBe(true);
  });

  it('M1 (S04): la raíz no provee RenameTraveler; solo lo compone el shell con la propagación', () => {
    setup(new InMemoryTravelerProfileRepository(SAMPLE_PROFILE));
    expect(() => TestBed.inject(RenameTraveler)).toThrow(/No provider/);
  });

  it('el nombre escrito al estrenar la cuenta cambia el Viajero que ya había, una sola vez', async () => {
    const repo = new InMemoryTravelerProfileRepository(SAMPLE_PROFILE);
    const store = setup(repo);
    await store.load();
    store.renameOnEntry('Viajera Nueva');
    await store.applyPendingName(new RenameTraveler(repo));
    expect(store.profile()?.name).toBe('Viajera Nueva');
    expect(repo.profile).toEqual({ ...SAMPLE_PROFILE, name: 'Viajera Nueva' });

    await store.rename('Otro Nombre', new RenameTraveler(repo));
    await store.applyPendingName(new RenameTraveler(repo));
    expect(store.profile()?.name).toBe('Otro Nombre');
  });
});
