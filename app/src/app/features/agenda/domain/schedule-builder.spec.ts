import type {
  AgendaEntryId,
  BookingItemId,
  RouteId,
  StopId,
  TripId,
} from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntry } from './agenda-entry';
import {
  buildSchedule,
  type ScheduleBooking,
  type ScheduleInput,
  type ScheduleRoute,
  type ScheduleStop,
} from './schedule-builder';
import { serializeScheduleItemKey } from './schedule-item-key';

const d = (value: string) => value as LocalDate;
const R1 = 'route-1' as RouteId;
const R2 = 'route-2' as RouteId;
const META = newMetadata('2026-11-28T10:00:00.000Z' as Instant);

function stop(
  id: string,
  name: string,
  nights: number,
  extra: Partial<ScheduleStop> = {},
): ScheduleStop {
  return {
    id: id as StopId,
    name,
    nights,
    connectedFromPrev: true,
    transportFromPrev: 'plane',
    ...extra,
  };
}

function route(routeId: RouteId, stops: ScheduleStop[]): ScheduleRoute {
  return { routeId, stops };
}

function booking(id: string, extra: Partial<ScheduleBooking>): ScheduleBooking {
  return {
    id: id as BookingItemId,
    category: 'activities',
    title: `Reserva ${id}`,
    status: 'pending',
    location: '',
    routeStopRef: null,
    startDate: null,
    ...extra,
  };
}

function entry(id: string, date: string, extra: Partial<AgendaEntry> = {}): AgendaEntry {
  return {
    id: id as AgendaEntryId,
    tripId: 't1' as TripId,
    date: d(date),
    time: null,
    type: 'activity',
    title: `Entrada ${id}`,
    location: '',
    notes: '',
    meta: META,
    ...extra,
  };
}

const LISBOA_OPORTO = route(R1, [stop('s1', 'Lisboa', 2), stop('s2', 'Oporto', 3)]);

function input(extra: Partial<ScheduleInput> = {}): ScheduleInput {
  return {
    tripStart: d('2027-06-01'),
    tripEnd: d('2027-06-06'),
    today: d('2026-11-28'),
    route: LISBOA_OPORTO,
    bookings: [],
    entries: [],
    ...extra,
  };
}

const keysOf = (date: string, schedule = buildSchedule(input())) =>
  (schedule.days.find((day) => day.date === date)?.items ?? []).map((item) =>
    serializeScheduleItemKey(item.key),
  );

describe('ScheduleBuilder (RN-47, D-44)', () => {
  describe('inicio y suma de noches', () => {
    it('empieza en startDate y suma las noches de cada parada, un día por noche', () => {
      const schedule = buildSchedule(input());
      expect(schedule.start).toBe('2027-06-01');
      expect(schedule.totalNights).toBe(5);
      expect(schedule.departure).toBe('2027-06-06');
      expect(schedule.days.map((day) => [day.date, day.dayNumber, day.stop?.name])).toEqual([
        ['2027-06-01', 1, 'Lisboa'],
        ['2027-06-02', 2, 'Lisboa'],
        ['2027-06-03', 3, 'Oporto'],
        ['2027-06-04', 4, 'Oporto'],
        ['2027-06-05', 5, 'Oporto'],
      ]);
    });

    it('pone el trayecto el día de llegada y una noche por cada noche de estancia', () => {
      expect(keysOf('2027-06-01')).toEqual(['night:route-1:s1:0']);
      expect(keysOf('2027-06-03')).toEqual(['leg:route-1:s2', 'night:route-1:s2:0']);
      expect(keysOf('2027-06-05')).toEqual(['night:route-1:s2:2']);
    });

    it('sin startDate empieza hoy y lo avisa', () => {
      const schedule = buildSchedule(input({ tripStart: null, tripEnd: null }));
      expect(schedule.start).toBe('2026-11-28');
      expect(schedule.days[0]?.date).toBe('2026-11-28');
      expect(schedule.warnings).toContainEqual({ kind: 'no-start-date' });
    });

    it('cruza el fin de mes y el 29 de febrero sin depender de la zona horaria', () => {
      const schedule = buildSchedule(
        input({
          tripStart: d('2028-02-27'),
          tripEnd: null,
          route: route(R1, [stop('s1', 'Roma', 4)]),
        }),
      );
      expect(schedule.days.map((day) => day.date)).toEqual([
        '2028-02-27',
        '2028-02-28',
        '2028-02-29',
        '2028-03-01',
      ]);
    });
  });

  describe('fecha de regreso (D-44)', () => {
    it('si las noches llegan justo a la fecha de regreso no avisa', () => {
      expect(buildSchedule(input()).warnings).toEqual([]);
    });

    it('si se pasa de la fecha de regreso avisa y no corta el calendario', () => {
      const schedule = buildSchedule(input({ tripEnd: d('2027-06-04') }));
      expect(schedule.days.at(-1)?.date).toBe('2027-06-05');
      expect(schedule.warnings).toEqual([
        { kind: 'past-return', departure: '2027-06-06', returnDate: '2027-06-04', extraDays: 2 },
      ]);
    });

    it('si acaba antes de la fecha de regreso no avisa ni rellena días', () => {
      const schedule = buildSchedule(input({ tripEnd: d('2027-06-20') }));
      expect(schedule.days).toHaveLength(5);
      expect(schedule.warnings).toEqual([]);
    });
  });

  describe('paradas con 0 noches', () => {
    const route0 = route(R1, [
      stop('s1', 'Lisboa', 1),
      stop('s2', 'Sintra', 0),
      stop('s3', 'Oporto', 1),
    ]);

    it('la parada de paso comparte día con la siguiente: trayectos el mismo día, sin noche', () => {
      const schedule = buildSchedule(input({ route: route0, tripEnd: null }));
      expect(schedule.totalNights).toBe(2);
      expect(keysOf('2027-06-02', schedule)).toEqual([
        'leg:route-1:s2',
        'leg:route-1:s3',
        'night:route-1:s3:0',
      ]);
      expect(schedule.days.find((day) => day.date === '2027-06-02')?.stop?.name).toBe('Oporto');
    });

    it('una ruta de solo paradas con 0 noches tiene el día de llegada y ninguna noche', () => {
      const schedule = buildSchedule(
        input({ route: route(R1, [stop('s1', 'Lisboa', 0), stop('s2', 'Sintra', 0)]) }),
      );
      expect(schedule.totalNights).toBe(0);
      expect(schedule.departure).toBe('2027-06-01');
      expect(schedule.days.map((day) => day.date)).toEqual(['2027-06-01']);
      expect(keysOf('2027-06-01', schedule)).toEqual(['leg:route-1:s2']);
    });

    it('las noches negativas cuentan como 0', () => {
      const schedule = buildSchedule(input({ route: route(R1, [stop('s1', 'Lisboa', -2)]) }));
      expect(schedule.totalNights).toBe(0);
    });

    it('sin ruta ni entradas el calendario está vacío', () => {
      const schedule = buildSchedule(input({ route: null }));
      expect(schedule.days).toEqual([]);
      expect(schedule.totalNights).toBe(0);
    });
  });

  it('un tramo cortado (connectedFromPrev = false) no genera trayecto', () => {
    const schedule = buildSchedule(
      input({
        route: route(R1, [
          stop('s1', 'Lisboa', 1),
          stop('s2', 'Oporto', 1, { connectedFromPrev: false }),
        ]),
      }),
    );
    expect(keysOf('2027-06-02', schedule)).toEqual(['night:route-1:s2:0']);
  });

  describe('ruta alternativa y cambio de ruta de agenda (C2, D-43)', () => {
    const alternative = route(R2, [stop('s9', 'Madrid', 1), stop('s10', 'Sevilla', 1)]);

    it('el calendario sale solo de la ruta que se le da (la de agenda) y sus claves llevan la ruta', () => {
      const schedule = buildSchedule(input({ route: alternative }));
      expect(schedule.days.map((day) => day.stop?.name)).toEqual(['Madrid', 'Sevilla']);
      expect(keysOf('2027-06-02', schedule)).toEqual(['leg:route-2:s10', 'night:route-2:s10:0']);
    });

    it('al cambiar la ruta de agenda las partidas de la ruta vieja no se cuelan y se avisa', () => {
      const old = booking('b1', { category: 'lodging', routeStopRef: 's1' as StopId });
      const schedule = buildSchedule(input({ route: alternative, bookings: [old] }));
      const titles = schedule.days.flatMap((day) => day.items.map((item) => item.bookingItemId));
      expect(titles).not.toContain('b1');
      expect(schedule.warnings).toContainEqual({
        kind: 'unplaced-booking',
        bookingItemId: 'b1',
        title: 'Reserva b1',
      });
    });

    it('las entradas propias se mantienen al cambiar de ruta', () => {
      const schedule = buildSchedule(
        input({ route: alternative, entries: [entry('e1', '2027-06-02')] }),
      );
      expect(keysOf('2027-06-02', schedule)).toContain('entry:e1');
    });
  });

  describe('cruce con las partidas de Reservas', () => {
    it('el alojamiento casado por routeStopRef da título y estado a las noches de su parada', () => {
      const hotel = booking('b1', {
        category: 'lodging',
        title: 'Hotel Ribeira',
        status: 'reserved',
        routeStopRef: 's2' as StopId,
      });
      const schedule = buildSchedule(input({ bookings: [hotel] }));
      const nights = schedule.days
        .flatMap((day) => day.items)
        .filter((item) => item.kind === 'night' && item.stopId === 's2');
      expect(nights).toHaveLength(3);
      expect(nights.every((n) => n.bookingTitle === 'Hotel Ribeira')).toBe(true);
      expect(nights.every((n) => n.bookingStatus === 'reserved')).toBe(true);
      expect(nights.map((n) => n.matchedBy)).toEqual(['ref', 'ref', 'ref']);
      expect(schedule.warnings).toEqual([]);
    });

    it('el transporte casado por routeStopRef se muestra en el trayecto que llega a esa parada', () => {
      const train = booking('b2', {
        category: 'transport',
        title: 'CP Alfa Pendular',
        status: 'paid',
        routeStopRef: 's2' as StopId,
      });
      const leg = buildSchedule(input({ bookings: [train] }))
        .days.flatMap((day) => day.items)
        .find((item) => item.kind === 'leg');
      expect(leg).toMatchObject({ bookingTitle: 'CP Alfa Pendular', bookingStatus: 'paid' });
    });

    it('sin routeStopRef cae a location solo como fallback legacy y lo avisa (01 §9.9)', () => {
      const hotel = booking('b1', {
        category: 'lodging',
        title: 'Pensão',
        location: 'Centro de Óporto, Portugal',
      });
      const schedule = buildSchedule(input({ bookings: [hotel] }));
      const night = schedule.days
        .flatMap((day) => day.items)
        .find((item) => item.kind === 'night' && item.stopId === 's2');
      expect(night).toMatchObject({ bookingTitle: 'Pensão', matchedBy: 'location' });
      expect(schedule.warnings).toEqual([
        { kind: 'location-fallback', bookingItemId: 'b1', title: 'Pensão', stopName: 'Oporto' },
      ]);
    });

    it('con routeStopRef no usa location aunque coincida con otra parada', () => {
      const hotel = booking('b1', {
        category: 'lodging',
        location: 'Lisboa',
        routeStopRef: 's2' as StopId,
      });
      const nights = buildSchedule(input({ bookings: [hotel] }))
        .days.flatMap((day) => day.items)
        .filter((item) => item.kind === 'night' && item.bookingItemId === 'b1');
      expect(nights.map((n) => n.stopId)).toEqual(['s2', 's2', 's2']);
    });

    it('las actividades y comidas van en su startDate, o en el primer día si no tienen', () => {
      const museum = booking('b3', { category: 'activities', startDate: d('2027-06-04') });
      const dinner = booking('b4', { category: 'food' });
      const schedule = buildSchedule(input({ bookings: [museum, dinner] }));
      expect(keysOf('2027-06-04', schedule)).toContain('booking:b3');
      expect(keysOf('2027-06-01', schedule)).toContain('booking:b4');
      const food = schedule.days[0]?.items.find((item) => item.kind === 'booking');
      expect(food?.category).toBe('food');
    });
  });

  describe('entradas propias (RN-48)', () => {
    it('ordena las actividades por hora y deja las que no tienen hora al final', () => {
      const schedule = buildSchedule(
        input({
          entries: [
            entry('e1', '2027-06-02', { time: null }),
            entry('e2', '2027-06-02', { time: '18:30' as never }),
            entry('e3', '2027-06-02', { time: '09:00' as never }),
          ],
        }),
      );
      expect(keysOf('2027-06-02', schedule)).toEqual([
        'night:route-1:s1:1',
        'entry:e3',
        'entry:e2',
        'entry:e1',
      ]);
    });

    it('una entrada fuera del rango crea su día, sin parada, con su número relativo al inicio', () => {
      const schedule = buildSchedule(input({ entries: [entry('e1', '2027-06-10')] }));
      const day = schedule.days.at(-1);
      expect(day).toMatchObject({ date: '2027-06-10', dayNumber: 10, stop: null });
    });

    it('una entrada anterior al inicio no tiene número de día', () => {
      const schedule = buildSchedule(input({ entries: [entry('e1', '2027-05-30')] }));
      expect(schedule.days[0]).toMatchObject({ date: '2027-05-30', dayNumber: null });
    });
  });
});
