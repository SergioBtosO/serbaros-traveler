import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { ProfileDbTables } from '@/shared/infrastructure/db/profile-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { InMemoryTravelerProfileRepository } from '../../testing/in-memory-traveler-profile-repository';
import {
  SAMPLE_PROFILE,
  travelerProfileRepositoryContract,
} from '../../testing/traveler-profile-repository.contract';
import { DexieTravelerProfileRepository } from './dexie-traveler-profile-repository';

/** Repositorio Dexie sobre una base fake-indexeddb aislada (sin tocar el global del navegador). */
function dexieRepository(factory: IDBFactory, name: string) {
  const db = new TravelerDb(name, { indexedDB: factory, IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: ProfileDbTables, useValue: db },
      { provide: DexieTravelerProfileRepository, useClass: DexieTravelerProfileRepository },
    ],
  });
  return { repo: injector.get(DexieTravelerProfileRepository), db };
}

let dbCount = 0;

travelerProfileRepositoryContract('memoria', async () => {
  const repository = new InMemoryTravelerProfileRepository();
  return { repository, reopen: () => repository };
});

travelerProfileRepositoryContract('Dexie (fake-indexeddb)', async () => {
  const factory = new IDBFactory();
  const name = `traveler-test-${++dbCount}`;
  return {
    repository: dexieRepository(factory, name).repo,
    reopen: () => dexieRepository(factory, name).repo,
  };
});

describe('DexieTravelerProfileRepository', () => {
  it('trata como ausente un registro corrupto', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'traveler-corrupt');
    await db.profile.put({
      key: 'current',
      id: 'no-uuid',
      name: '',
      createdAt: 'ayer',
      seenNotifications: [],
    });
    expect(await repo.get()).toBeNull();
  });

  it('guarda el perfil en la tabla profile con la clave current', async () => {
    const { repo, db } = dexieRepository(new IDBFactory(), 'traveler-shape');
    await repo.save(SAMPLE_PROFILE);
    expect(await db.profile.get('current')).toEqual({ key: 'current', ...SAMPLE_PROFILE });
  });
});
