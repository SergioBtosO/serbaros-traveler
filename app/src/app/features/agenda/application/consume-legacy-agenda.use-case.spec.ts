import type { TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { ImmediateTransactionRunner } from '@/shared/kernel/testing/immediate-transaction-runner';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { serializeScheduleItemKey } from '../domain/schedule-item-key';
import {
  FakeAgendaRouteReader,
  FakeBookingItemsReader,
  FakeLegacyAgendaPayloadReader,
  InMemoryAgendaEntryRepository,
  InMemoryAgendaMigrationLog,
  InMemoryExperienceRepository,
  META,
  agendaRoute,
  bookingItem,
} from '../testing/agenda-doubles';
import { ConsumeLegacyAgendaPayload } from './consume-legacy-agenda.use-case';
import type { LegacyAgendaPayload } from './legacy-agenda-payload-reader';

const T = 't1' as TripId;
/** JPEG mínimo en base64 (FF D8 FF). Sin PII: datos sintéticos. */
const PHOTO = 'data:image/jpeg;base64,/9j/';
const S1 = '00000000-0000-4000-8000-0000000000a1';
const S2 = '00000000-0000-4000-8000-0000000000a2';

const PAYLOAD: LegacyAgendaPayload = {
  tripId: T,
  entries: [
    {
      id: 'ag_1700000000000_abc',
      date: '2027-06-02',
      time: '',
      type: 'food',
      location: 'Lisboa',
      title: 'Cena en Alfama',
      notes: 'Fado',
    },
    {
      id: 'ag_bad',
      date: 'no-es-fecha',
      time: '',
      type: 'activity',
      location: '',
      title: 'Sin fecha',
      notes: '',
    },
    {
      id: 'ag_2',
      date: '2027-06-03',
      time: '9:5',
      type: 'rara',
      location: '',
      title: 'Paseo',
      notes: '',
    },
  ],
  experiences: {
    leg_stop_2_x: { done: true, rating: 4, review: 'Tren puntual', photo: '' },
    hotel_stop_1_x_1: { done: true, rating: 0, review: '', photo: PHOTO },
    bk_bki_1_z: { done: false, rating: 5, review: 'Museo', photo: '' },
    ent_ag_1700000000000_abc: { done: true, rating: 3, review: '', photo: '' },
    hotel_stop_desconocida_0: { done: true, rating: 2, review: '', photo: '' },
    leg_stop_1_x: { done: false, rating: 0, review: '', photo: '' },
    ent_ag_bad: { done: true, rating: 1, review: '', photo: 'data:image/gif;base64,R0lG' },
  },
  idMap: { [S1]: 'stop_1_x', [S2]: 'stop_2_x', t1: 'trip_1' },
};

function setup() {
  const payloads = new FakeLegacyAgendaPayloadReader();
  const log = new InMemoryAgendaMigrationLog();
  const routes = new FakeAgendaRouteReader();
  const bookings = new FakeBookingItemsReader();
  const entries = new InMemoryAgendaEntryRepository();
  const experiences = new InMemoryExperienceRepository();
  const files = new InMemoryFileStorage();
  const useCase = new ConsumeLegacyAgendaPayload(
    payloads,
    log,
    routes,
    bookings,
    entries,
    experiences,
    files,
    new SequentialIdGenerator(),
    new ImmediateTransactionRunner(),
    new FixedClock(),
  );
  payloads.payloads.set(T, PAYLOAD);
  routes.routes.set(
    T,
    agendaRoute('r1', [
      [S1, 'Lisboa', 2],
      [S2, 'Oporto', 2],
    ]),
  );
  bookings.items.set(T, [bookingItem('b-new', { category: 'activities', legacyId: 'bki_1_z' })]);
  return { useCase, payloads, log, entries, experiences, files };
}

const keys = (experiences: InMemoryExperienceRepository) =>
  [...experiences.rows.values()].map((e) => serializeScheduleItemKey(e.itemKey)).sort();

describe('ConsumeLegacyAgendaPayload (B1, MigrationRecord localStorage#agenda-v1)', () => {
  it('pasa entradas y valoraciones, traduce las claves legacy y guarda las fotos', async () => {
    const { useCase, entries, experiences, files, log } = setup();
    const result = await useCase.execute(T);
    expect(result.ok && result.value.status).toBe('consumed');

    const created = [...entries.rows.values()];
    expect(created.map((e) => [e.title, e.date, e.time, e.type, e.legacyId])).toEqual([
      ['Cena en Alfama', '2027-06-02', null, 'food', 'ag_1700000000000_abc'],
      ['Paseo', '2027-06-03', null, 'activity', 'ag_2'],
    ]);
    const dinner = created[0]!;

    expect(keys(experiences)).toEqual(
      ['booking:b-new', `entry:${dinner.id}`, `leg:r1:${S2}`, `night:r1:${S1}:1`].sort(),
    );
    const hotel = [...experiences.rows.values()].find((e) => e.itemKey.kind === 'night');
    expect(hotel).toMatchObject({ done: true, rating: null, photo: { mimeType: 'image/jpeg' } });
    expect(files.files.size).toBe(1);

    const record = log.rows.get(T);
    expect(record?.counts).toEqual({
      entries: 2,
      experiences: 4,
      photos: 1,
      skipped: 1,
      unresolved: 2,
      photosSkipped: 0,
      kept: 0,
    });
    expect(Object.values(record?.idMap ?? {})).toEqual(['ag_1700000000000_abc', 'ag_2']);
  });

  it('es idempotente: la segunda vez no duplica nada ni vuelve a leer el payload', async () => {
    const { useCase, entries, experiences, payloads } = setup();
    await useCase.execute(T);
    const second = await useCase.execute(T);
    expect(second.ok && second.value.status).toBe('already');
    expect(entries.rows.size).toBe(2);
    expect(experiences.rows.size).toBe(4);
    expect(payloads.reads).toBe(1);
  });

  it('sin payload (o vacío) no registra nada', async () => {
    const { useCase, payloads, log } = setup();
    payloads.payloads.set(T, { ...PAYLOAD, entries: [], experiences: {} });
    expect(await useCase.execute(T)).toEqual({ ok: true, value: { status: 'none' } });
    expect(await useCase.execute('otro' as TripId)).toEqual({
      ok: true,
      value: { status: 'none' },
    });
    expect(log.rows.size).toBe(0);
  });

  it('si FileStorage no acepta la foto no escribe nada y se puede reintentar', async () => {
    const { useCase, files, log, entries, experiences } = setup();
    files.full = true;
    const failed = await useCase.execute(T);
    expect(!failed.ok && failed.error.code).toBe('LEGACY_AGENDA_NOT_CONSUMED');
    expect([log.rows.size, entries.rows.size, experiences.rows.size, files.files.size]).toEqual([
      0, 0, 0, 0,
    ]);
    files.full = false;
    const retried = await useCase.execute(T);
    expect(retried.ok && retried.value.status).toBe('consumed');
    expect([entries.rows.size, experiences.rows.size, files.files.size]).toEqual([2, 4, 1]);
  });

  it('una experiencia V1 con la misma clave gana a la legacy', async () => {
    const { useCase, experiences, log } = setup();
    const itemKey = { kind: 'leg', routeId: 'r1', stopId: S2 } as never;
    await experiences.save({
      tripId: T,
      itemKey,
      done: false,
      rating: 1,
      review: 'V1',
      photo: null,
      meta: META,
    });
    await useCase.execute(T);
    expect((await experiences.get(T, itemKey))?.review).toBe('V1');
    expect(log.rows.get(T)?.counts['kept']).toBe(1);
  });

  it('cuenta las fotos legacy que no son una imagen admitida', async () => {
    const { useCase, payloads, log } = setup();
    payloads.payloads.set(T, {
      ...PAYLOAD,
      experiences: { leg_stop_2_x: { done: true, rating: 0, review: '', photo: 'data:x' } },
    });
    await useCase.execute(T);
    expect(log.rows.get(T)?.counts).toMatchObject({ experiences: 1, photos: 0, photosSkipped: 1 });
  });
});
