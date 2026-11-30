import type { StopId, TripId } from '@/shared/kernel/domain/ids';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { serializeScheduleItemKey } from '../domain/schedule-item-key';
import {
  FakeAgendaRouteReader,
  FakeAgendaTripReader,
  FakeBookingItemsReader,
  InMemoryAgendaEntryRepository,
  InMemoryExperienceRepository,
  META,
  agendaRoute,
  agendaTrip,
  bookingItem,
} from '../testing/agenda-doubles';
import { GetTripAgendaQuery } from './get-trip-agenda.query';

const T = 't1' as TripId;

function setup() {
  const trips = new FakeAgendaTripReader();
  const routes = new FakeAgendaRouteReader();
  const bookings = new FakeBookingItemsReader();
  const entries = new InMemoryAgendaEntryRepository();
  const experiences = new InMemoryExperienceRepository();
  const query = new GetTripAgendaQuery(
    trips,
    routes,
    bookings,
    entries,
    experiences,
    new FixedClock('2026-11-28T23:30:00.000Z'),
  );
  trips.trips.set(T, agendaTrip(T, '2027-06-01', '2027-06-04'));
  routes.routes.set(
    T,
    agendaRoute('r1', [
      ['s1', 'Lisboa', 2],
      ['s2', 'Oporto', 2],
    ]),
  );
  return { query, trips, routes, bookings, experiences };
}

describe('GetTripAgendaQuery', () => {
  it('es null si el viaje no existe', async () => {
    expect(await setup().query.execute('otro' as TripId)).toBeNull();
  });

  it('sin partidas (adaptador nulo de bookings) monta el calendario solo con la ruta de agenda', async () => {
    const agenda = await setup().query.execute(T);
    expect(agenda?.schedule.days.map((d) => d.date)).toEqual([
      '2027-06-01',
      '2027-06-02',
      '2027-06-03',
      '2027-06-04',
    ]);
    expect(agenda?.routeName).toBe('Ruta principal');
    expect(agenda?.stops).toBe(2);
    expect(agenda?.schedule.warnings).toEqual([
      { kind: 'past-return', departure: '2027-06-05', returnDate: '2027-06-04', extraDays: 1 },
    ]);
  });

  it('cruza las partidas de bookings por routeStopRef y avisa del fallback por location', async () => {
    const { query, bookings } = setup();
    bookings.items.set(T, [
      bookingItem('b1', { title: 'Hotel Chiado', routeStopRef: 's1' as StopId, status: 'paid' }),
      bookingItem('b2', { title: 'Pensão', location: 'Oporto centro' }),
    ]);
    const agenda = await query.execute(T);
    const nights = agenda!.schedule.days.flatMap((d) => d.items).filter((i) => i.kind === 'night');
    expect(nights.map((n) => [n.stopId, n.bookingTitle, n.matchedBy])).toEqual([
      ['s1', 'Hotel Chiado', 'ref'],
      ['s1', 'Hotel Chiado', 'ref'],
      ['s2', 'Pensão', 'location'],
      ['s2', 'Pensão', 'location'],
    ]);
    expect(agenda!.schedule.warnings).toContainEqual({
      kind: 'location-fallback',
      bookingItemId: 'b2',
      title: 'Pensão',
      stopName: 'Oporto',
    });
  });

  it('sin startDate usa el hoy del reloj (zona del dispositivo) y lo avisa', async () => {
    const { query, trips } = setup();
    trips.trips.set(T, agendaTrip(T, null));
    const agenda = await query.execute(T);
    expect(agenda?.schedule.start).toBe('2026-11-28');
    expect(agenda?.schedule.warnings).toContainEqual({ kind: 'no-start-date' });
  });

  it('devuelve las experiencias por clave y el avance sobre el calendario', async () => {
    const { query, experiences } = setup();
    const itemKey = { kind: 'night', routeId: 'r1', stopId: 's1', nightIndex: 0 } as const;
    await experiences.save({
      tripId: T,
      itemKey: itemKey as never,
      done: true,
      rating: 5,
      review: '',
      photo: null,
      meta: META,
    });
    const agenda = await query.execute(T);
    expect(agenda?.experiences.get(serializeScheduleItemKey(itemKey as never))?.rating).toBe(5);
    expect(agenda?.progress).toMatchObject({ done: 1, total: 5, percent: 20, averageRating: 5 });
  });
});
