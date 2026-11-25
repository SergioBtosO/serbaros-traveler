import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import {
  buildActivity,
  buildPendingNotifications,
  countUnseen,
  type ActivityInput,
  type TripAlertInput,
} from './notification-policy';

const TODAY = '2026-11-25' as LocalDate;

function trip(overrides: Partial<TripAlertInput> = {}): TripAlertInput {
  return {
    tripId: 't1',
    title: 'Eurotrip',
    startDate: null,
    pendingBookings: 0,
    hasOrigins: false,
    membersWithoutOrigin: 0,
    unconfirmedMembers: 0,
    history: [],
    ...overrides,
  };
}

const entry = (at: string, message = at): ActivityInput => ({
  message,
  category: 'trip',
  at: at as Instant,
});

describe('buildPendingNotifications (RN-66)', () => {
  it('sin viajes no hay pendientes', () => {
    expect(buildPendingNotifications([], TODAY)).toEqual([]);
  });

  it('avisa del viaje que empieza hoy, mañana y dentro de 30 días, pero no a 31 ni en el pasado', () => {
    const texts = ['2026-11-25', '2026-11-26', '2026-12-25', '2026-12-26', '2026-11-24'].flatMap(
      (start) =>
        buildPendingNotifications([trip({ startDate: start as LocalDate })], TODAY).map(
          (n) => n.text,
        ),
    );
    expect(texts).toEqual([
      'Eurotrip empieza hoy',
      'Eurotrip empieza en 1 día',
      'Eurotrip empieza en 30 días',
    ]);
  });

  it('usa las claves y los destinos del legacy', () => {
    const pending = buildPendingNotifications(
      [
        trip({
          startDate: '2026-12-01' as LocalDate,
          pendingBookings: 2,
          hasOrigins: true,
          membersWithoutOrigin: 1,
          unconfirmedMembers: 3,
        }),
      ],
      TODAY,
    );
    expect(pending.map((n) => [n.key, n.target, n.text])).toEqual([
      ['start_t1_2026-12-01', 'agenda', 'Eurotrip empieza en 6 días'],
      ['pend_t1_2', 'booking', '2 reservas pendientes en Eurotrip'],
      ['nohome_t1_1', 'groups', '1 persona sin origen en Eurotrip'],
      ['trvpend_t1_3', 'members', '3 integrantes sin confirmar en Eurotrip'],
    ]);
  });

  it('solo cuenta personas sin origen si el viaje tiene orígenes', () => {
    expect(buildPendingNotifications([trip({ membersWithoutOrigin: 4 })], TODAY)).toEqual([]);
  });

  it('usa «Viaje» si no hay título', () => {
    expect(
      buildPendingNotifications([trip({ title: '', pendingBookings: 1 })], TODAY)[0]?.text,
    ).toBe('1 reserva pendiente en Viaje');
  });
});

describe('buildActivity (RN-66)', () => {
  it('toma 15 por viaje, ordena por fecha y limita a 30', () => {
    const many = (prefix: string) =>
      Array.from({ length: 20 }, (_, i) =>
        entry(`2026-11-${String(25 - i).padStart(2, '0')}T${prefix}:00:00.000Z`),
      );
    const activity = buildActivity([
      trip({ tripId: 'a', history: many('10') }),
      trip({ tripId: 'b', history: many('11') }),
      trip({ tripId: 'c', history: many('12') }),
    ]);
    expect(activity).toHaveLength(30);
    expect(activity[0]?.tripId).toBe('c');
    expect(activity.filter((a) => a.tripId === 'a').length).toBeLessThanOrEqual(15);
    const dates = activity.map((a) => a.at);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe('countUnseen (RN-67)', () => {
  it('cuenta las pendientes cuya clave no está vista', () => {
    const pending = buildPendingNotifications(
      [trip({ pendingBookings: 1, unconfirmedMembers: 1 })],
      TODAY,
    );
    expect(countUnseen(pending, new Set())).toBe(2);
    expect(countUnseen(pending, new Set(['pend_t1_1']))).toBe(1);
  });
});
