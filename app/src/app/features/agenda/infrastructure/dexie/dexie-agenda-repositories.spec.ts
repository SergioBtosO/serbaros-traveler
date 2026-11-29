import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { AgendaDbTables } from '@/shared/infrastructure/db/agenda-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { ConcurrencyConflictError } from '@/shared/kernel/application/concurrency-conflict';
import { touch } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, FileId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import { createAgendaEntry, type AgendaEntry } from '../../domain/agenda-entry';
import type { Experience } from '../../domain/experience';
import type { ScheduleItemKey } from '../../domain/schedule-item-key';
import { META } from '../../testing/agenda-doubles';
import { toExperienceRecord } from './agenda-record-mappers';
import { DexieAgendaMigrationLog } from './dexie-agenda-migration-log';
import { DexieAgendaEntryRepository, DexieExperienceRepository } from './dexie-agenda-repositories';

let count = 0;
function setup() {
  const db = new TravelerDb(`agenda-test-${++count}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const injector = Injector.create({
    providers: [
      { provide: AgendaDbTables, useValue: db },
      { provide: DexieAgendaEntryRepository, useClass: DexieAgendaEntryRepository },
      { provide: DexieExperienceRepository, useClass: DexieExperienceRepository },
      { provide: DexieAgendaMigrationLog, useClass: DexieAgendaMigrationLog },
    ],
  });
  return {
    db,
    entries: injector.get(DexieAgendaEntryRepository),
    experiences: injector.get(DexieExperienceRepository),
    log: injector.get(DexieAgendaMigrationLog),
  };
}

const T1 = 't1' as TripId;
const T10 = 't10' as TripId;
const NIGHT: ScheduleItemKey = {
  kind: 'night',
  routeId: 'r1' as RouteId,
  stopId: 's1' as StopId,
  nightIndex: 2,
};

function entry(id: string, tripId: TripId, date: string): AgendaEntry {
  const result = createAgendaEntry(
    id as AgendaEntryId,
    tripId,
    { date, time: '', type: 'note', title: `Nota ${id}`, location: '', notes: '' },
    META,
    'ag_legacy' as never,
  );
  if (!result.ok) throw new Error('fixture');
  return result.value;
}

const experience: Experience = {
  tripId: T1,
  itemKey: NIGHT,
  done: true,
  rating: 4,
  review: 'Bien',
  photo: { fileId: 'f1' as FileId, mimeType: 'image/jpeg', sizeBytes: 1200 },
  meta: META,
};

describe('Repositorios Dexie de agenda (fake-indexeddb)', () => {
  it('guarda y relee entradas por viaje, ordenadas por fecha, con legacyId', async () => {
    const { entries } = setup();
    await entries.save(entry('e2', T1, '2027-06-03'));
    await entries.save(entry('e1', T1, '2027-06-01'));
    await entries.save(entry('e3', T10, '2027-06-02'));
    const list = await entries.listByTrip(T1);
    expect(list.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(list[0]).toEqual(entry('e1', T1, '2027-06-01'));
  });

  it('control optimista: rechaza guardar sobre una versión que no es la anterior', async () => {
    const { entries } = setup();
    const first = entry('e1', T1, '2027-06-01');
    await entries.save(first);
    const next = { ...first, meta: touch(first.meta, '2026-11-29T10:00:00.000Z' as Instant) };
    await entries.save(next);
    await expect(entries.save(next)).rejects.toBeInstanceOf(ConcurrencyConflictError);
    await expect(entries.save(first)).rejects.toBeInstanceOf(ConcurrencyConflictError);
  });

  it('borra por id y por viaje sin tocar los demás viajes', async () => {
    const { entries } = setup();
    await entries.save(entry('e1', T1, '2027-06-01'));
    await entries.save(entry('e2', T10, '2027-06-01'));
    await entries.delete('e1' as AgendaEntryId);
    await entries.delete('e1' as AgendaEntryId);
    expect(await entries.get('e1' as AgendaEntryId)).toBeNull();
    await entries.deleteByTrip(T10);
    expect(await entries.listByTrip(T10)).toEqual([]);
  });

  it('guarda experiencias con su clave serializada y la foto como FileRef', async () => {
    const { experiences, db } = setup();
    await experiences.save(experience);
    expect(await experiences.get(T1, NIGHT)).toEqual(experience);
    expect((await db.experiences.toArray())[0]?.itemKey).toBe('night:r1:s1:2');
    await expect(experiences.save(experience)).rejects.toBeInstanceOf(ConcurrencyConflictError);
    await experiences.deleteByTrip(T1);
    expect(await experiences.listByTrip(T1)).toEqual([]);
  });

  it('un registro ilegible se omite sin borrarlo', async () => {
    const { experiences, db } = setup();
    await db.experiences.put({ ...toExperienceRecord(experience), itemKey: 'hotel_s1_0' });
    await db.experiences.put({
      ...toExperienceRecord({ ...experience, itemKey: { kind: 'entry', entryId: 'e9' as never } }),
      data: { done: true, rating: 9, review: '', photo: null },
    });
    expect(await experiences.listByTrip(T1)).toEqual([]);
    expect(await db.experiences.count()).toBe(2);
  });

  it('el MigrationRecord de agenda se busca por viaje sin confundir t1 con t10', async () => {
    const { log, db } = setup();
    const at = '2026-11-28T10:00:00.000Z' as Instant;
    await log.record({
      id: 'm10',
      tripId: T10,
      appliedAt: at,
      checksum: 'abc',
      counts: { entries: 1 },
      idMap: {},
    });
    expect(await log.find(T1)).toBeNull();
    await log.record({
      id: 'm1',
      tripId: T1,
      appliedAt: at,
      checksum: 'def',
      counts: {},
      idMap: { n: 'l' },
    });
    expect(await log.find(T1)).toMatchObject({ id: 'm1', checksum: 'def', idMap: { n: 'l' } });
    expect((await db.migrations.get('m1'))?.sourceKey).toBe('localStorage#agenda-v1');
    await log.removeForTrip(T1);
    expect(await log.find(T1)).toBeNull();
    expect(await log.find(T10)).toMatchObject({ id: 'm10', counts: { entries: 1 } });
  });
});
