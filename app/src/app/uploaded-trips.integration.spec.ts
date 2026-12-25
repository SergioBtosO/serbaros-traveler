import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { prepareTrips } from '@/features/data-portability/application/trip-preparation';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { DeleteTrip } from '@/features/trips/application/delete-trip.use-case';
import { DuplicateTrip } from '@/features/trips/application/duplicate-trip.use-case';
import { ListTripsQuery } from '@/features/trips/application/list-trips.query';
import { RenameLinkedMembers } from '@/features/trips/application/rename-linked-members.use-case';
import { UpdateTripDefinition } from '@/features/trips/application/update-trip-definition.use-case';
import { toDefinitionInput } from '@/features/trips/domain/trip-definition';
import { TripRepository } from '@/features/trips/application/trip-repository';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { UploadedTrips } from '@/shared/kernel/application/uploaded-trips';
import type { TravelerProfileId, TripId } from '@/shared/kernel/domain/ids';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { DEVICE_FEATURE_PROVIDERS } from './core/shell/device-features.providers';
import { SHELL_FEATURE_PROVIDERS } from './core/shell/shell-features.providers';

/** Un viaje subido (TV2-023) está a la vez en el dispositivo y en la cuenta, con el mismo id. */
class Signed extends AccountTrips {
  ids = new Set<string>();
  signedIn = () => true;
  override account = () => 'yo';
  has = (id: string) => this.ids.has(id);
  listed = (ids: readonly string[]) => ids.forEach((id) => this.ids.add(id));
  override forgotten = (id: string) => void this.ids.delete(id);
  failed = () => undefined;
}

let n = 0;
async function setup() {
  const sent: string[] = [];
  const answers = new Map<string, () => Response>();
  const api = new TravelerApi(async (url, init = {}) => {
    const request = `${init.method ?? 'GET'} ${String(url).replace('/api/v1', '').split('?')[0]}`;
    sent.push(request);
    const answer = answers.get(request);
    if (!answer) throw new TypeError('sin red');
    return answer();
  });
  const accounts = new Signed();
  const db = new TravelerDb(`subidos-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  TestBed.configureTestingModule({
    providers: [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      provideProfileFeature(),
      ...SHELL_FEATURE_PROVIDERS,
      { provide: TravelerApi, useValue: api },
      { provide: AccountTrips, useValue: accounts },
    ],
  });
  const device = createEnvironmentInjector(
    [...DEVICE_FEATURE_PROVIDERS, DexieTripDataGateway],
    TestBed.inject(EnvironmentInjector),
  );
  const gateway = device.get(DexieTripDataGateway);
  const parsed = new JsonLegacyFormatReader().parseFile(
    JSON.stringify(FIXTURES.exportUnificado),
    NOW,
  );
  if (!parsed.ok) throw new Error(parsed.error.code);
  const ids = new SequentialIdGenerator();
  const { trips } = await gateway.conform(
    (await prepareTrips(parsed.value.trips, { kind: 'fresh', ids }, () => null)).trips,
  );
  await gateway.apply({ put: trips, delete: [] });
  const id = trips[0].id as TripId;
  const uploads = TestBed.inject(UploadedTrips);
  return { sent, answers, accounts, device, gateway, trips, id, uploads, db };
}

const problem = (code: string, status: number) =>
  new Response(JSON.stringify({ code, status }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

describe('Viajes subidos a la cuenta (TV2-023)', () => {
  it('respaldar y restaurar encima no pide nada a la cuenta ni borra el viaje de allí', async () => {
    const { sent, accounts, gateway, trips, id, uploads } = await setup();
    accounts.listed([id]);
    await uploads.note(id, 'uploaded');

    const exported = await gateway.exportAll();
    expect(exported.map((t) => t.id).sort()).toEqual(trips.map((t) => t.id).sort());
    await gateway.apply({ put: exported, delete: [], replaceAll: true });
    expect(await gateway.exportAll()).toHaveLength(trips.length);

    expect(sent).toEqual([]);
    expect(uploads.isReadOnly(id)).toBe(true);
  });

  it('sin sesión el original se lee, se duplica y se borra, pero no se cambia', async () => {
    const { id, uploads, db } = await setup();
    await uploads.note(id, 'uploaded');
    const trip = await TestBed.inject(TripRepository).get(id);
    const before = JSON.stringify(await db.trips.get(id));

    const edited = await TestBed.inject(UpdateTripDefinition).execute({
      tripId: id,
      expectedVersion: trip!.meta.version,
      definition: { ...toDefinitionInput(trip!.definition), title: 'Otro' },
    });
    expect(edited).toMatchObject({ ok: false, error: { code: 'ACCOUNT_TRIP_UPLOADED' } });
    expect(JSON.stringify(await db.trips.get(id))).toBe(before);

    const copy = await TestBed.inject(DuplicateTrip).execute(id);
    expect(copy.ok && uploads.isReadOnly(copy.value.id)).toBe(false);
    expect((await TestBed.inject(DeleteTrip).execute(id)).ok).toBe(true);
  });

  it('cambiar el nombre del perfil no toca el original', async () => {
    const { id, uploads, db } = await setup();
    const record = (await db.trips.get(id))!;
    const members = [
      { id: 'yo', name: 'Antes', travelerProfileId: 'perfil', role: 'organizer' },
    ] as const;
    const repository = {
      list: async () => [{ ...(await TestBed.inject(TripRepository).get(id))!, members }],
      save: vi.fn(),
    };
    const clock = { now: () => record.updatedAt } as never;
    const rename = (marks: UploadedTrips | null) =>
      new RenameLinkedMembers(repository as never, clock, marks).execute(
        'perfil' as TravelerProfileId,
        'Después',
      );
    await uploads.note(id, 'uploaded');
    await rename(uploads);
    expect(repository.save).not.toHaveBeenCalled();
    await rename(null);
    expect(repository.save).toHaveBeenCalledOnce();
  });

  it('con sesión se ve el de la cuenta; si allí ya no existe, vuelve a verse el original', async () => {
    const { answers, accounts, id, trips } = await setup();
    accounts.listed([id]);
    answers.set('GET /trips', () => json({ items: [], nextCursor: null }));
    answers.set(`GET /trips/${id}`, () => problem('SERVICE_UNAVAILABLE', 503));
    const list = async () =>
      (await TestBed.inject(TripRepository).list()).map((t) => t.id as string);
    // Que no salga en la lista no basta para darlo por borrado.
    expect(await list()).toHaveLength(trips.length - 1);
    answers.set(`GET /trips/${id}`, () => problem('TRIP_NOT_FOUND', 404));
    expect(await list()).toContain(id);
    // El respaldo usa siempre los del dispositivo.
    expect(await TestBed.inject(ListTripsQuery).execute()).toHaveLength(trips.length);
  });

  it('la marca se lee al volver a abrir la app y «enviando» se puede quitar', async () => {
    const { id, uploads, trips } = await setup();
    const other = trips[1].id;
    await uploads.note(id, 'uploaded');
    await uploads.note(id, 'sending');
    await uploads.note(other, 'sending');
    await uploads.load();
    expect([uploads.state(id), uploads.state(other)]).toEqual(['uploaded', 'sending']);
    await uploads.notSent(id);
    await uploads.notSent(other);
    await uploads.load();
    expect([uploads.state(id), uploads.state(other)]).toEqual(['uploaded', null]);
  });
});
