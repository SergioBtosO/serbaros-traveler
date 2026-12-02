import { Injector } from '@angular/core';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { Clock } from '@/shared/kernel/application/clock';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { PlanningDbTables } from '@/shared/infrastructure/db/planning-tables';
import { TravelerDb } from '@/shared/infrastructure/db/traveler-db';
import { GEOCODING_CACHE_TTL_MS } from '../../application/geocoding-cache';
import { DexieGeocodingCache } from './dexie-geocoding-cache';

const SAMPLE_PLACE = {
  name: 'Kioto',
  countryNameEs: 'Japón',
  countryNameEn: 'Japan',
  point: { lat: 35.0116, lon: 135.7681 },
};

describe('DexieGeocodingCache (ADR-015, TV1-038b)', () => {
  function setup(initialMs = Date.parse('2026-12-01T10:00:00.000Z')) {
    let currentMs = initialMs;
    const db = new TravelerDb(`geocode-cache-${Math.random()}`, {
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const clock: Clock = {
      now: () => new Date(currentMs).toISOString() as Instant,
      today: () => new Date(currentMs).toISOString().slice(0, 10) as LocalDate,
    };
    const cache = Injector.create({
      providers: [
        { provide: PlanningDbTables, useValue: db },
        { provide: Clock, useValue: clock },
        { provide: DexieGeocodingCache, useClass: DexieGeocodingCache },
      ],
    }).get(DexieGeocodingCache);

    return {
      db,
      cache,
      advanceMs: (ms: number) => {
        currentMs += ms;
      },
    };
  }

  it('guarda y devuelve resultados vigentes antes de los 30 días', async () => {
    const { db, cache, advanceMs } = setup();
    await cache.set('kioto|es|6', [SAMPLE_PLACE]);

    advanceMs(GEOCODING_CACHE_TTL_MS - 1000);
    expect(await cache.get('kioto|es|6')).toEqual([SAMPLE_PLACE]);
    db.close();
  });

  it('caduca a los 30 días, devuelve null y elimina la entrada', async () => {
    const { db, cache, advanceMs } = setup();
    await cache.set('kioto|es|6', [SAMPLE_PLACE]);

    advanceMs(GEOCODING_CACHE_TTL_MS);
    expect(await cache.get('kioto|es|6')).toBeNull();
    expect(await db.geocodeCache.count()).toBe(0);
    db.close();
  });

  it('purga entradas expiradas al escribir una nueva', async () => {
    const { db, cache, advanceMs } = setup();
    await cache.set('antigua|es|6', [SAMPLE_PLACE]);

    advanceMs(GEOCODING_CACHE_TTL_MS + 5000);
    await cache.set('nueva|es|6', [SAMPLE_PLACE]);

    expect(await db.geocodeCache.get('antigua|es|6')).toBeUndefined();
    expect(await db.geocodeCache.get('nueva|es|6')).toBeDefined();
    db.close();
  });
});
