import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import type { TripRepository } from '../application/trip-repository';
import { nextVersion, sampleTrip, tripId } from './trip-fixtures';

/** Un repositorio limpio y la forma de abrir otro sobre el mismo almacenamiento. */
export interface TripRepositoryFixture {
  readonly repository: TripRepository;
  readonly reopen: () => TripRepository;
}

/**
 * Test de contrato de TripRepository: lo pasan el doble en memoria y el adaptador Dexie (con
 * fake-indexeddb). En V2 lo pasará el adaptador de la API.
 */
export function tripRepositoryContract(
  name: string,
  create: () => Promise<TripRepositoryFixture>,
): void {
  describe(`TripRepository · contrato · ${name}`, () => {
    it('sin viajes: get devuelve null y list una lista vacía', async () => {
      const { repository } = await create();
      expect(await repository.get(tripId(1))).toBeNull();
      expect(await repository.list()).toEqual([]);
    });

    it('lo guardado se lee igual, también desde otra instancia', async () => {
      const { repository, reopen } = await create();
      const trip = sampleTrip(1);
      await repository.save(trip);
      expect(await repository.get(trip.id)).toEqual(trip);
      expect(await reopen().get(trip.id)).toEqual(trip);
    });

    it('list ordena del modificado más recientemente al más antiguo', async () => {
      const { repository } = await create();
      const old = sampleTrip(1, '2026-11-20T10:00:00.000Z');
      const recent = sampleTrip(2, '2026-11-24T10:00:00.000Z');
      await repository.save(old);
      await repository.save(recent);
      expect((await repository.list()).map((t) => t.id)).toEqual([recent.id, old.id]);
      await repository.save(nextVersion(old, '2026-11-25T10:00:00.000Z'));
      expect((await repository.list()).map((t) => t.id)).toEqual([old.id, recent.id]);
    });

    it('guardar la versión siguiente sustituye el viaje', async () => {
      const { repository } = await create();
      const trip = sampleTrip(1);
      await repository.save(trip);
      const renamed = nextVersion(trip, '2026-11-26T10:00:00.000Z', 'Japón y Corea');
      await repository.save(renamed);
      expect(await repository.get(trip.id)).toEqual(renamed);
      expect(renamed.meta.version).toBe(2);
    });

    it('control optimista: no pisa una versión más nueva guardada por otra pestaña (O2)', async () => {
      const { repository, reopen } = await create();
      const trip = sampleTrip(1);
      await repository.save(trip);
      const fromTabA = nextVersion(trip, '2026-11-26T10:00:00.000Z', 'Pestaña A');
      const fromTabB = nextVersion(trip, '2026-11-26T10:01:00.000Z', 'Pestaña B');
      await repository.save(fromTabA);
      await expect(reopen().save(fromTabB)).rejects.toBeInstanceOf(ConcurrencyConflictError);
      expect((await repository.get(trip.id))?.definition.title).toBe('Pestaña A');
    });

    it('control optimista: crear un viaje con un id que ya existe es un conflicto', async () => {
      const { repository } = await create();
      await repository.save(sampleTrip(1));
      await expect(repository.save(sampleTrip(1))).rejects.toBeInstanceOf(ConcurrencyConflictError);
    });

    it('delete borra el viaje, no toca los demás y es idempotente', async () => {
      const { repository, reopen } = await create();
      await repository.save(sampleTrip(1));
      await repository.save(sampleTrip(2));
      await repository.delete(tripId(1));
      await repository.delete(tripId(1));
      expect(await reopen().get(tripId(1))).toBeNull();
      expect((await reopen().list()).map((t) => t.id)).toEqual([tripId(2)]);
    });
  });
}
