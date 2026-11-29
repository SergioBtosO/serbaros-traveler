import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, FileId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { agendaProgress } from './agenda-progress';
import {
  emptyExperience,
  isBlankExperience,
  isRated,
  parseRating,
  reviseExperience,
  withPhoto,
  type Experience,
} from './experience';
import { buildSchedule } from './schedule-builder';
import { serializeScheduleItemKey, type ScheduleItemKey } from './schedule-item-key';

const META = newMetadata('2026-11-28T10:00:00.000Z' as Instant);
const T = 't1' as TripId;
const R = 'r1' as RouteId;
const night = (n: number): ScheduleItemKey => ({
  kind: 'night',
  routeId: R,
  stopId: 's1' as StopId,
  nightIndex: n,
});
const PHOTO = { fileId: 'f1' as FileId, mimeType: 'image/jpeg' as const, sizeBytes: 10 };

function experience(key: ScheduleItemKey, patch: Partial<Experience> = {}): Experience {
  return { ...emptyExperience(T, key, META), ...patch };
}

describe('Experience (M10, RN-49)', () => {
  it.each([0, null])('%s es «sin nota»', (value) => {
    expect(parseRating(value)).toEqual({ ok: true, value: null });
  });

  it.each([1, 5])('acepta %s estrellas', (value) => {
    expect(parseRating(value)).toEqual({ ok: true, value });
  });

  it.each([6, -1, 2.5])('rechaza %s estrellas', (value) => {
    const result = parseRating(value);
    expect(!result.ok && result.error.code).toBe('EXPERIENCE_RATING_INVALID');
  });

  it('cambia solo lo que se pide y recorta la reseña', () => {
    const base = experience(night(0), { done: true, photo: PHOTO });
    const result = reviseExperience(base, { rating: 4, review: '  Genial  ' });
    expect(result.ok && result.value).toMatchObject({
      done: true,
      rating: 4,
      review: 'Genial',
      photo: PHOTO,
    });
  });

  it('una experiencia sin nada es «vacía»; con foto ya cuenta como calificada', () => {
    const blank = experience(night(0));
    expect(isBlankExperience(blank)).toBe(true);
    expect(isRated(blank)).toBe(false);
    const photo = withPhoto(blank, PHOTO);
    expect(isBlankExperience(photo)).toBe(false);
    expect(isRated(photo)).toBe(true);
    expect(isRated(experience(night(0), { done: true }))).toBe(false);
  });
});

describe('agendaProgress (RN-49, RN-51)', () => {
  const schedule = buildSchedule({
    tripStart: '2027-06-01' as LocalDate,
    tripEnd: null,
    today: '2026-11-28' as LocalDate,
    route: {
      routeId: R,
      stops: [
        {
          id: 's1' as StopId,
          name: 'Lisboa',
          nights: 3,
          connectedFromPrev: true,
          transportFromPrev: 'plane',
        },
      ],
    },
    bookings: [],
    entries: [
      {
        id: 'e1' as AgendaEntryId,
        tripId: T,
        date: '2027-06-01' as LocalDate,
        time: null,
        type: 'activity',
        title: 'Tranvía 28',
        location: '',
        notes: '',
        meta: META,
      },
    ],
  });
  const map = (...list: Experience[]) =>
    new Map(list.map((e) => [serializeScheduleItemKey(e.itemKey), e]));

  it('sin experiencias: 0 % y sin nota media', () => {
    expect(agendaProgress(schedule, new Map())).toMatchObject({
      done: 0,
      total: 4,
      percent: 0,
      activities: 1,
      averageRating: null,
      rated: [],
    });
  });

  it('cuenta hechos, media de las notas con un decimal y fotos', () => {
    const progress = agendaProgress(
      schedule,
      map(
        experience(night(0), { done: true, rating: 5 }),
        experience(night(1), { rating: 4, photo: PHOTO }),
        experience({ kind: 'entry', entryId: 'e1' as AgendaEntryId }, { done: true, rating: 4 }),
      ),
    );
    expect(progress).toMatchObject({
      done: 2,
      total: 4,
      percent: 50,
      averageRating: 4.3,
      ratings: 3,
      photos: 1,
    });
    expect(progress.rated).toHaveLength(3);
  });

  it('las experiencias que no están en el calendario actual no cuentan', () => {
    const other = experience(
      { kind: 'night', routeId: 'r2' as RouteId, stopId: 's9' as StopId, nightIndex: 0 },
      { done: true, rating: 1 },
    );
    expect(agendaProgress(schedule, map(other))).toMatchObject({ done: 0, averageRating: null });
  });

  it('un calendario vacío da 0 % (sin dividir por cero)', () => {
    const empty = buildSchedule({
      tripStart: null,
      tripEnd: null,
      today: '2026-11-28' as LocalDate,
      route: null,
      bookings: [],
      entries: [],
    });
    expect(agendaProgress(empty, new Map())).toMatchObject({ total: 0, percent: 0 });
  });
});
