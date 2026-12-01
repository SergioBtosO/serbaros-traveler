import type { Member, Trip } from '@/features/trips/public-api';
import { toReportHeader, toReportMember } from './report-trip-reader';

/** Integrante sintético con todos los datos personales rellenos (ficticios). */
const member = (overrides: Partial<Member> = {}): Member =>
  ({
    id: 'm1',
    name: 'Integrante Uno',
    role: 'organizer',
    status: 'pending',
    color: '#10b981',
    travelerProfileId: null,
    livesIn: null,
    itinerary: { joinsAt: null, leavesAt: null },
    personalData: {
      document: 'DOC-SINTETICO-1',
      birthDate: '1990-01-01',
      phone: '+00 000 000 000',
      email: 'sintetico@example.invalid',
      city: 'Ciudadsecreta',
      country: 'Paissecreto',
    },
    ...overrides,
  }) as unknown as Member;

const trip = (members: Member[]): Trip =>
  ({
    id: 't1',
    definition: {
      title: 'Viaje',
      dates: { start: '2027-04-01', end: null },
      membersMin: 2,
      membersMax: 6,
      baseCurrency: 'USD',
      budgetGoal: null,
      cover: null,
    },
    members,
    origins: [],
    groups: [],
  }) as unknown as Trip;

describe('ACL de trips para el informe (D-07, ADR-007)', () => {
  it('de cada integrante solo salen nombre, rol traducido y estado', () => {
    expect(toReportMember(member())).toEqual({
      name: 'Integrante Uno',
      role: 'Organizador',
      status: 'pending',
    });
  });

  it('ningún dato personal llega a la cabecera del informe', () => {
    const header = toReportHeader(trip([member(), member({ role: 'guest', status: 'inactive' })]));
    const text = JSON.stringify(header);
    for (const secret of [
      'DOC-SINTETICO-1',
      '1990-01-01',
      '+00 000 000 000',
      'sintetico@example.invalid',
      'Ciudadsecreta',
      'Paissecreto',
    ]) {
      expect(text).not.toContain(secret);
    }
    expect(header).toMatchObject({
      title: 'Viaje',
      startDate: '2027-04-01',
      endDate: null,
      membersMin: 2,
      membersMax: 6,
      baseCurrency: 'USD',
    });
    expect(header.members[1]).toEqual({
      name: 'Integrante Uno',
      role: 'Invitado',
      status: 'inactive',
    });
  });
});
