import type { BookingItemId, FileId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { InMemoryFileStorage } from '@/shared/kernel/testing/in-memory-file-storage';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { createAgendaEntry } from '../domain/agenda-entry';
import type { Experience } from '../domain/experience';
import { serializeScheduleItemKey, type ScheduleItemKey } from '../domain/schedule-item-key';
import {
  FakeAgendaRouteReader,
  InMemoryAgendaEntryRepository,
  InMemoryAgendaMigrationLog,
  InMemoryExperienceRepository,
  META,
  agendaRoute,
} from '../testing/agenda-doubles';
import { CountAgendaSummaries } from './agenda-summaries.query';
import {
  CopyTripAgendaWithRepositories,
  RemoveTripAgendaWithRepositories,
} from './trip-agenda.use-cases';

const FROM = 'from' as TripId;
const TO = 'to' as TripId;
const AT = '2026-12-01T09:00:00.000Z' as Instant;

function experience(tripId: TripId, itemKey: ScheduleItemKey, extra: Partial<Experience> = {}) {
  return {
    tripId,
    itemKey,
    done: true,
    rating: 4,
    review: '',
    photo: null,
    meta: META,
    ...extra,
  } as Experience;
}

async function setup() {
  const entries = new InMemoryAgendaEntryRepository();
  const experiences = new InMemoryExperienceRepository();
  const routes = new FakeAgendaRouteReader();
  const files = new InMemoryFileStorage();
  const log = new InMemoryAgendaMigrationLog();
  routes.routes.set(FROM, agendaRoute('r-from', [['s1', 'Lisboa', 2]]));
  routes.routes.set(TO, agendaRoute('r-to', [['s1-copy', 'Lisboa', 2]]));
  const entry = createAgendaEntry(
    'e1' as never,
    FROM,
    { date: '2027-06-01', time: '10:00', type: 'note', title: 'Check-in', location: '', notes: '' },
    META,
    'ag_1' as never,
  );
  if (!entry.ok) throw new Error('fixture');
  await entries.save(entry.value);
  const photo = await files.put({
    fileId: 'f1' as FileId,
    tripId: FROM,
    mimeType: 'image/jpeg',
    blob: new Blob(['jpg']),
  });
  await experiences.save(
    experience(
      FROM,
      { kind: 'night', routeId: 'r-from' as never, stopId: 's1' as StopId, nightIndex: 0 },
      { photo },
    ),
  );
  await experiences.save(experience(FROM, { kind: 'entry', entryId: 'e1' as never }));
  await experiences.save(
    experience(FROM, { kind: 'booking', bookingItemId: 'b1' as BookingItemId }),
  );
  await experiences.save(
    experience(FROM, { kind: 'leg', routeId: 'r-otra' as never, stopId: 's1' as StopId }),
  );
  await log.record({ id: 'm1', tripId: FROM, appliedAt: AT, checksum: 'x', counts: {}, idMap: {} });
  return { entries, experiences, routes, files, log };
}

describe('Cascadas de agenda por viaje (DuplicateTrip, DeleteTrip)', () => {
  it('copia entradas y experiencias con ids nuevos y claves remapeadas, y duplica la foto', async () => {
    const { entries, experiences, routes, files } = await setup();
    const copy = new CopyTripAgendaWithRepositories(
      entries,
      experiences,
      routes,
      files,
      new SequentialIdGenerator(),
    );
    await copy.execute(
      FROM,
      TO,
      {
        stops: new Map([['s1' as StopId, 's1-copy' as StopId]]),
        bookingItems: new Map([['b1' as BookingItemId, 'b1-copy' as BookingItemId]]),
      },
      AT,
    );
    const [copiedEntry] = await entries.listByTrip(TO);
    expect(copiedEntry).toMatchObject({ title: 'Check-in', meta: { version: 1, createdAt: AT } });
    expect(copiedEntry?.id).not.toBe('e1');
    expect(copiedEntry?.legacyId).toBeUndefined();

    const copied = await experiences.listByTrip(TO);
    expect(copied.map((e) => serializeScheduleItemKey(e.itemKey)).sort()).toEqual(
      ['booking:b1-copy', `entry:${copiedEntry!.id}`, 'night:r-to:s1-copy:0'].sort(),
    );
    const night = copied.find((e) => e.itemKey.kind === 'night');
    expect(night?.photo?.fileId).not.toBe('f1');
    expect(files.files.get(night!.photo!.fileId)?.tripId).toBe(TO);
    expect(await experiences.listByTrip(FROM)).toHaveLength(4);
  });

  it('borra entradas, experiencias y el MigrationRecord del viaje; es idempotente', async () => {
    const { entries, experiences, log } = await setup();
    const remove = new RemoveTripAgendaWithRepositories(entries, experiences, log);
    await remove.execute(FROM);
    await remove.execute(FROM);
    expect(entries.rows.size).toBe(0);
    expect(experiences.rows.size).toBe(0);
    expect(log.rows.size).toBe(0);
  });

  it('GetAgendaSummariesQuery cuenta entradas y experiencias por viaje (D-43)', async () => {
    const { entries, experiences } = await setup();
    expect(await new CountAgendaSummaries(entries, experiences).execute([FROM, TO])).toEqual([
      { tripId: FROM, entries: 1, experiences: 4 },
      { tripId: TO, entries: 0, experiences: 0 },
    ]);
  });
});
