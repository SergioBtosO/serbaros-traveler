import type { MemberId, OriginId, StopId } from '@/shared/kernel/domain/ids';
import { EMPTY_ITINERARY, type Member } from './member';
import type { Origin } from './origin';
import { describeSpan, routePresence, travelerSpan, type RouteStopRef } from './traveler-span';

const stop = (n: number, name: string): RouteStopRef => ({
  id: `00000000-0000-4000-8000-00000004000${n}` as StopId,
  name,
});
const STOPS = [stop(1, 'Madrid'), stop(2, 'Valencia'), stop(3, 'Barcelona'), stop(4, 'Roma')];
const ORIGIN: Origin = {
  id: '00000000-0000-4000-8000-000000080001' as OriginId,
  name: 'Bogotá',
  countryName: 'Colombia',
  point: null,
  preferences: {
    joinStopId: STOPS[1].id,
    leaveStopId: null,
    arrivalMode: 'bus',
    departureMode: null,
  },
};
const member = (patch: Partial<Member> = {}): Member => ({
  id: '00000000-0000-4000-8000-000000020001' as MemberId,
  name: 'Ana',
  role: 'traveler',
  status: 'confirmed',
  color: '#22d3ee',
  travelerProfileId: null,
  livesIn: null,
  itinerary: EMPTY_ITINERARY,
  personalData: {},
  ...patch,
});

describe('travelerSpan (RN-18, TV1-029)', () => {
  it('sin recorrido ni origen, hace la ruta completa', () => {
    const span = travelerSpan(member(), [], STOPS);
    expect(span).toMatchObject({ start: 0, end: 3, full: true, warnings: [] });
    expect(describeSpan(span, STOPS)).toEqual({
      route: 'Madrid → 2 paradas → Roma',
      tag: 'Ruta completa',
    });
  });

  it('hereda del origen dónde se une y en qué llega; lo propio manda', () => {
    const fromOrigin = travelerSpan(member({ livesIn: ORIGIN.id }), [ORIGIN], STOPS);
    expect(fromOrigin).toMatchObject({ start: 1, end: 3, full: false, arrivalMode: 'bus' });
    expect(describeSpan(fromOrigin, STOPS)).toEqual({
      route: 'Valencia → 1 parada → Roma',
      tag: '3 de 4 paradas',
    });

    const own = travelerSpan(
      member({
        livesIn: ORIGIN.id,
        itinerary: { ...EMPTY_ITINERARY, leaveStopId: STOPS[2].id, arrivalMode: 'train' },
      }),
      [ORIGIN],
      STOPS,
    );
    expect(own).toMatchObject({ start: 1, end: 2, arrivalMode: 'train' });
    expect(describeSpan(own, STOPS).route).toBe('Valencia → Barcelona');
  });

  it('avisa si la parada ya no está en la ruta o si deja la ruta antes de unirse', () => {
    const gone = travelerSpan(
      member({ itinerary: { ...EMPTY_ITINERARY, joinStopId: stop(9, 'X').id } }),
      [],
      STOPS,
    );
    expect(gone.start).toBe(0);
    expect(gone.warnings[0]).toContain('se une en el destino');

    const backwards = travelerSpan(
      member({
        itinerary: { ...EMPTY_ITINERARY, joinStopId: STOPS[2].id, leaveStopId: STOPS[0].id },
      }),
      [],
      STOPS,
    );
    expect(backwards).toMatchObject({ start: 2, end: 3 });
    expect(backwards.warnings[0]).toBe(
      'La parada donde deja la ruta no está después de Barcelona: se asume el final',
    );
  });

  it('sin paradas no hay tramo ni resumen', () => {
    const span = travelerSpan(member(), [], []);
    expect(span.start).toBe(-1);
    expect(describeSpan(span, [])).toEqual({ route: '', tag: '' });
  });

  it('routePresence: quién está en cada parada, sin los de baja', () => {
    const ana = member({ livesIn: ORIGIN.id });
    const luis = member({ id: '00000000-0000-4000-8000-000000020002' as MemberId, name: 'Luis' });
    const baja = member({
      id: '00000000-0000-4000-8000-000000020003' as MemberId,
      status: 'inactive',
    });
    const presence = routePresence([ana, luis, baja], [ORIGIN], STOPS);
    expect(presence.get(STOPS[0].id)).toEqual([luis.id]);
    expect(presence.get(STOPS[3].id)).toEqual([ana.id, luis.id]);
  });
});
