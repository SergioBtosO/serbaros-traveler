import expected from '../../../docs/testing/subidas-S10.json';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { AddAgendaEntry } from '@/features/agenda/application/agenda-entry.use-cases';
import { SaveBookingItem } from '@/features/bookings/application/booking.use-cases';
import type { BookingItemInput } from '@/features/bookings/domain/booking-item';
import { SetTripExchangeRates } from '@/features/finance/application/exchange-rate.use-cases';
import { Contribute } from '@/features/finance/application/fund.use-cases';
import { RegisterPayment } from '@/features/finance/application/payment.use-cases';
import { AddRouteStop } from '@/features/planning/application/route-stop.use-cases';
import { CreateTrip } from '@/features/trips/application/create-trip.use-case';
import { SaveGroup } from '@/features/trips/application/group.use-cases';
import { AddMember, DeactivateMember } from '@/features/trips/application/member.use-cases';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import type { LocalDate } from '@/shared/kernel/domain/time';
import { prepareTrips } from '@/features/data-portability/application/trip-preparation';
import { DexieTripDataGateway } from '@/features/data-portability/infrastructure/dexie/dexie-trip-data-gateway';
import { JsonLegacyFormatReader } from '@/features/data-portability/infrastructure/legacy-format/json-legacy-format-reader';
import { FIXTURES, NOW } from '@/features/data-portability/testing/legacy-fixtures';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { UploadSource } from '@/features/trip-upload/application/upload-ports';
import {
  checkSnapshot,
  UploadTrip,
} from '@/features/trip-upload/application/upload-trip.use-cases';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import { provideSharedInfrastructure } from '@/shared/infrastructure/shared-infrastructure.providers';
import { AccountTrips } from '@/shared/kernel/application/account-trips';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { TRIP_UPLOAD_PROVIDERS } from './core/shell/trip-upload.routes';
import { SHELL_FEATURE_PROVIDERS } from './core/shell/shell-features.providers';

/**
 * Lo que envía la app para los viajes sintéticos del export unificado. La API sube estos mismos cuerpos
 * (`TripImportHttpTest`) y comprueba que sus saldos coinciden.
 */

class Signed extends AccountTrips {
  ids = new Set<string>();
  signedIn = () => true;
  override account = () => 'yo';
  has = (id: string) => this.ids.has(id);
  listed = (ids: readonly string[]) => ids.forEach((id) => this.ids.add(id));
  failed = () => undefined;
}

let n = 0;
async function setup() {
  const sent: { url: string; init: RequestInit }[] = [];
  const api = new TravelerApi(async (url, init = {}) => {
    sent.push({ url: String(url), init });
    if (init.method?.toUpperCase() !== 'POST') throw new TypeError('sin red');
    const body = { alreadyInAccount: false, notices: [], pendingFiles: [], status: 'completed' };
    return new Response(JSON.stringify(body), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  const db = new TravelerDb(`subida-${++n}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const ids = new SequentialIdGenerator();
  TestBed.configureTestingModule({
    providers: [
      provideSharedInfrastructure(),
      { provide: TravelerDb, useValue: db },
      provideProfileFeature(),
      ...SHELL_FEATURE_PROVIDERS,
      { provide: TravelerApi, useValue: api },
      { provide: AccountTrips, useClass: Signed },
      { provide: IdGenerator, useValue: ids },
      { provide: Clock, useValue: new FixedClock(NOW) },
    ],
  });
  const device = createEnvironmentInjector(
    [...TRIP_UPLOAD_PROVIDERS, DexieTripDataGateway],
    TestBed.inject(EnvironmentInjector),
  );
  const gateway = device.get(DexieTripDataGateway);
  const parsed = new JsonLegacyFormatReader().parseFile(
    JSON.stringify(FIXTURES.exportUnificado),
    NOW,
  );
  if (!parsed.ok) throw new Error(parsed.error.code);
  const { trips } = await gateway.conform(
    (await prepareTrips(parsed.value.trips, { kind: 'fresh', ids }, () => null)).trips,
  );
  await gateway.apply({ put: trips, delete: [] });
  return { sent, device, db, tripIds: trips.map((trip) => trip.id as TripId) };
}

const done = <T>(result: Result<T, DomainError>): T => {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
};

/** Un viaje hecho y tocado con la app: lo que nunca trae una importación. */
async function editedTrip({ device, db }: Awaited<ReturnType<typeof setup>>): Promise<TripId> {
  const day = (n: number) => `2027-05-0${n}` as LocalDate;
  const eur = (amountMinor: number) => ({ amountMinor, currency: 'EUR' as const });
  const { id: tripId } = done(
    await device.get(CreateTrip).execute({
      title: 'Viaje Editado Ficticio',
      startDate: day(1),
      endDate: day(9),
      membersMin: 1,
      membersMax: 6,
      baseCurrency: 'EUR',
    }),
  );
  const add = async (name: string) =>
    done(await device.get(AddMember).execute({ tripId, member: { name } })).memberId;
  const uno = await add('Viajera Uno');
  const dos = await add('Viajero Dos');
  const tres = await add('Viajera Tres');
  done(
    await device.get(SetTripExchangeRates).execute({ tripId, rates: { USD: '1.2345', MXN: '20' } }),
  );
  done(
    await device.get(SaveGroup).execute({
      tripId,
      groupId: null,
      name: 'Habitación 1',
      types: ['room'],
      memberIds: [uno, dos],
    }),
  );
  done(
    await device.get(AddRouteStop).execute({
      tripId,
      place: {
        name: 'Ciudad Ficticia',
        countryKey: null,
        countryNameEs: '',
        countryNameEn: '',
        point: { lat: 10, lon: 20 },
      } as never,
      paint: { color: '#10b981', category: 'visited' } as never,
      autoPaintCountry: null,
    }),
  );
  const item = {
    category: 'activities',
    title: 'Excursión',
    status: 'paid',
    cost: { amountMinor: 10001, currency: 'USD' },
    payer: { kind: 'member', memberId: uno },
    participants: { mode: 'manual', ids: [uno, dos, tres] },
    startDate: day(2),
    endDate: day(2),
    location: '',
    code: 'LOC-1',
    url: 'https://example.com/r',
    notes: '',
  } as const satisfies BookingItemInput;
  const save = async (change: Partial<BookingItemInput>) =>
    done(
      await device
        .get(SaveBookingItem)
        .execute({ tripId, itemId: null, item: { ...item, ...change } }),
    );
  await save({
    split: {
      kind: 'shares',
      entries: [
        { memberId: uno, shares: 1.25 },
        { memberId: dos, shares: 2 },
        { memberId: tres, shares: 0.5 },
      ],
    },
  });
  await save({
    title: 'Cena',
    cost: eur(1000),
    payer: { kind: 'member', memberId: tres },
    participants: { mode: 'manual', ids: [uno, tres] },
    split: {
      kind: 'exact',
      entries: [
        { memberId: uno, amountMinor: 333 },
        { memberId: tres, amountMinor: 667 },
      ],
    },
  });
  // Como los datos antiguos: todos los participantes son de gente que ya no existe.
  const orphan = await save({
    title: 'Museo',
    cost: eur(500),
    participants: { mode: 'manual', ids: [dos] },
  });
  const record = JSON.stringify(await db.bookingItems.get(orphan.id));
  const ghost = '00000000-0000-4000-8000-0000000000ff';
  const broken = JSON.parse(record) as { data: { participants: { ids: string[] } } };
  broken.data.participants.ids = [ghost];
  await db.bookingItems.put(broken as never);
  done(
    await device.get(RegisterPayment).execute({
      tripId,
      payment: {
        from: dos,
        to: uno,
        amount: { amountMinor: 2500, currency: 'MXN' },
        type: 'full',
        date: day(3),
        method: 'Transferencia',
        notes: 'nota',
      } as never,
      receipt: null,
    }),
  );
  done(
    await device.get(Contribute).execute({
      tripId,
      memberId: dos,
      amount: eur(4000),
      date: day(1),
      method: 'Efectivo',
      notes: '',
    }),
  );
  done(
    await device.get(AddAgendaEntry).execute(tripId, {
      date: day(2),
      time: '10:30',
      type: 'activity',
      title: 'Paseo',
      location: 'Puerto',
      notes: '',
    }),
  );
  done(await device.get(DeactivateMember).execute({ tripId, memberId: tres }));
  return tripId;
}

describe('Subida de un viaje guardado (TV2-023)', () => {
  it('escribe el cuerpo acordado con la API', async () => {
    const context = await setup();
    const { device, tripIds } = context;
    const requests = [];
    for (const tripId of [...tripIds, await editedTrip(context)]) {
      const snapshot = (await device.get(UploadSource).read(tripId))!;
      expect(snapshot.unreadable).toBe(0);
      const { bundle, problems } = checkSnapshot(snapshot, {
        personalData: true,
        codes: true,
        attachments: false,
      });
      expect(problems).toEqual([]);
      requests.push({ bundle, netBalances: snapshot.netBalances });
    }
    expect(JSON.parse(JSON.stringify(requests))).toEqual(expected);
  });

  it('envía los mismos bytes que resume en Content-Digest, y el original no cambia', async () => {
    const { device, tripIds, sent, db } = await setup();
    const id = tripIds[0];
    const before = JSON.stringify(await db.trips.get(id));
    const outcome = await device.get(UploadTrip).execute({
      tripId: id,
      choices: { personalData: false, codes: false, attachments: false },
      memberId: null,
    });
    expect(outcome).toMatchObject({ kind: 'done' });
    const [{ url, init }] = sent;
    expect(url).toBe('/api/v1/trip-imports');
    const headers = new Headers(init.headers);
    const bytes = new TextEncoder().encode(init.body as string);
    const hash = btoa(
      String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))),
    );
    expect(headers.get('Content-Digest')).toBe(`sha-256=:${hash}:`);
    expect(headers.get('Idempotency-Key')).toBeTruthy();
    expect(JSON.parse(init.body as string).bundle.personalData).toEqual([]);
    expect(JSON.stringify(await db.trips.get(id))).toBe(before);
  });

  it('un registro que la app no sabe leer cuenta como ilegible', async () => {
    const { device, tripIds, db } = await setup();
    const id = tripIds[0];
    const unreadable = async () => (await device.get(UploadSource).read(id))!.unreadable;
    await db.payments.put({ id: 'roto', tripId: id, schemaVersion: 99 } as never);
    expect(await unreadable()).toBe(1);
    await db.commonFunds.put({ tripId: id, schemaVersion: 99 } as never);
    expect(await unreadable()).toBe(2);
    await db.legacyPayloads.put({ tripId: id, schemaVersion: 99 } as never);
    expect(await unreadable()).toBe(3);
  });
});
