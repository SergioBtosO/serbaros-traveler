import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import { DexieActivityLog } from './dexie-activity-log';
import { TravelerDb } from './traveler-db';

function setup(name: string) {
  const db = new TravelerDb(name, { indexedDB: new IDBFactory(), IDBKeyRange });
  const clock = new FixedClock('2026-11-28T10:00:00.000Z');
  const log = Injector.create({
    providers: [
      { provide: TravelerDb, useValue: db },
      { provide: Clock, useValue: clock },
      { provide: IdGenerator, useValue: new SequentialIdGenerator() },
      { provide: DexieActivityLog, useClass: DexieActivityLog },
    ],
  }).get(DexieActivityLog);
  return { db, clock, log };
}

/** Registro de `legacyPayloads` con el historial importado del legacy. */
const legacyPayload = (tripId: string, history: unknown) => ({
  tripId,
  payloadVersion: 1 as const,
  payload: JSON.stringify({ tripId, history }),
  createdAt: '2026-11-20T10:00:00.000Z',
});

describe('DexieActivityLog (RN-10)', () => {
  it('anota en orden, del más reciente al más antiguo, y por viaje', async () => {
    const { log, clock } = setup('activity-order');
    await log.record('t1', { category: 'route', text: 'Primera' });
    clock.set('2026-11-28T11:00:00.000Z');
    await log.record('t1', { category: 'budget', text: 'Segunda' });
    await log.record('t2', { category: 'trip', text: 'Otro viaje' });
    expect((await log.list('t1')).map((e) => [e.category, e.text, e.imported])).toEqual([
      ['budget', 'Segunda', false],
      ['route', 'Primera', false],
    ]);
  });

  it('conserva solo las 50 más recientes del viaje', async () => {
    const { log, clock } = setup('activity-limit');
    for (let i = 0; i < 53; i++) {
      clock.set(`2026-11-28T10:${String(i).padStart(2, '0')}:00.000Z`);
      await log.record('t1', { category: 'route', text: `Cambio ${i}` });
    }
    const entries = await log.recorded('t1');
    expect(entries).toHaveLength(50);
    expect(entries[0]!.text).toBe('Cambio 52');
    expect(entries.at(-1)!.text).toBe('Cambio 3');
  });

  it('muestra también el historial legacy importado, sin reescribirlo', async () => {
    const { db, log } = setup('activity-imported');
    await db.legacyPayloads.put(
      legacyPayload('t1', [
        { id: 'hist_1', ts: '2026-11-01T09:00:00.000Z', category: 'member', message: 'Legacy' },
        {
          id: 'hist_2',
          ts: '2026-11-02T09:00:00.000Z',
          category: 'raro',
          message: 'Sin categoría',
        },
        { nada: true },
      ]),
    );
    await log.record('t1', { category: 'route', text: 'V1' });
    expect((await log.list('t1')).map((e) => [e.text, e.category, e.imported])).toEqual([
      ['V1', 'route', false],
      ['Sin categoría', 'trip', true],
      ['Legacy', 'member', true],
    ]);
    // Solo las de V1, para exportarlas.
    expect((await log.recorded('t1')).map((e) => e.text)).toEqual(['V1']);
  });

  it('«Borrar historial» quita las de V1 y oculta las importadas, sin tocar legacyPayloads', async () => {
    const { db, log, clock } = setup('activity-clear');
    const record = legacyPayload('t1', [
      { id: 'hist_1', ts: '2026-11-01T09:00:00.000Z', category: 'route', message: 'Legacy' },
    ]);
    await db.legacyPayloads.put(record);
    await log.record('t1', { category: 'route', text: 'V1' });
    expect(await log.clearedAt('t1')).toBeNull();
    await log.clear('t1');
    expect(await log.clearedAt('t1')).toBe('2026-11-28T10:00:00.000Z');
    expect(await log.clearedAt('t2')).toBeNull();
    expect(await log.list('t1')).toEqual([]);
    expect(await db.legacyPayloads.get('t1')).toEqual(record);
    clock.set('2026-11-28T12:00:00.000Z');
    await log.record('t1', { category: 'trip', text: 'Después' });
    expect((await log.list('t1')).map((e) => e.text)).toEqual(['Después']);
  });
});
