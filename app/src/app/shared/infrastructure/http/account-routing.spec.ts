import { inject, Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountTrips, NoAccountTrips } from '@/shared/kernel/application/account-trips';
import { commandRoute, portRoute, withAccount } from './account-routing';

abstract class Store {
  abstract get(id: string): Promise<string>;
  abstract save(item: { id: string }): Promise<string>;
}
class LocalStore extends Store {
  get = async (id: string) => `dispositivo ${id}`;
  save = async ({ id }: { id: string }) => `guardado ${id}`;
}
class Rename {
  constructor(private readonly store: Store) {}
  execute(input: { tripId: string }): Promise<string> {
    return this.store.get(input.tripId);
  }
}
class Backup {
  constructor(readonly store: Store) {}
}
@Injectable()
class Reader {
  readonly store = inject(Store);
}
class OnlyA extends NoAccountTrips {
  override has(id = ''): boolean {
    return id === 'A';
  }
}

function setup() {
  const decorate = withAccount({
    providers: [],
    routes: [
      portRoute(Store, () => ({ get: async (id) => `cuenta ${id}` })),
      commandRoute(
        Rename,
        () =>
          async ({ tripId }) =>
            `renombrado ${tripId}`,
      ),
    ],
    unrouted: [Backup],
  });
  TestBed.configureTestingModule({
    providers: [
      { provide: AccountTrips, useClass: OnlyA },
      decorate([
        { provide: Store, useClass: LocalStore },
        { provide: Rename, useFactory: (s: Store) => new Rename(s), deps: [Store] },
        { provide: Backup, useFactory: (s: Store) => new Backup(s), deps: [Store] },
        Reader,
      ]),
    ],
  });
}

describe('withAccount (TV2-011)', () => {
  beforeEach(setup);

  it('elige por viaje, también a través de otros proveedores', async () => {
    const { store } = TestBed.inject(Reader);
    expect(await store.get('A')).toBe('cuenta A');
    expect(await store.get('B')).toBe('dispositivo B');
    expect(await TestBed.inject(Rename).execute({ tripId: 'A' })).toBe('renombrado A');
    expect(await TestBed.inject(Rename).execute({ tripId: 'B' })).toBe('dispositivo B');
  });

  it('lo que la cuenta no sabe hacer falla; nunca se guarda en el dispositivo', async () => {
    const store = TestBed.inject(Store);
    await expect(store.save({ id: 'A' })).rejects.toThrow('Store.save no llega a la cuenta');
    expect(await store.save({ id: 'B' })).toBe('guardado B');
  });

  it('el respaldo recibe el repositorio del dispositivo', async () => {
    expect(await TestBed.inject(Backup).store.get('A')).toBe('dispositivo A');
  });
});
