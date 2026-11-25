import type { Instant } from '@/shared/kernel/domain/time';
import {
  createTravelerProfile,
  getInitials,
  markNotificationsSeen,
  parseTravelerName,
  renameTraveler,
  TRAVELER_NAME_MAX,
  type TravelerId,
  type TravelerProfile,
} from './traveler-profile';

const ID = '11111111-1111-4111-8111-111111111111' as TravelerId;
const AT = '2026-11-25T10:00:00.000Z' as Instant;

function profile(): TravelerProfile {
  const result = createTravelerProfile(ID, 'Ana', AT);
  if (!result.ok) throw new Error('perfil de prueba no válido');
  return result.value;
}

describe('TravelerProfile', () => {
  it('normaliza el nombre: recorta y colapsa espacios', () => {
    expect(parseTravelerName('  Ana   María ')).toEqual({ ok: true, value: 'Ana María' });
  });

  it('rechaza un nombre vacío', () => {
    const result = parseTravelerName('   ');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('TRAVELER_NAME_REQUIRED');
  });

  it(`acepta ${TRAVELER_NAME_MAX} caracteres y rechaza uno más`, () => {
    expect(parseTravelerName('a'.repeat(TRAVELER_NAME_MAX)).ok).toBe(true);
    const result = parseTravelerName('a'.repeat(TRAVELER_NAME_MAX + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('TRAVELER_NAME_TOO_LONG');
  });

  it('crea el perfil sin notificaciones vistas', () => {
    expect(profile()).toEqual({ id: ID, name: 'Ana', createdAt: AT, seenNotifications: [] });
  });

  it('renombra conservando id, fecha de alta y notificaciones vistas', () => {
    const seen = markNotificationsSeen(profile(), ['start_t1_2026-12-01']);
    const result = renameTraveler(seen, ' Bea ');
    expect(result).toEqual({ ok: true, value: { ...seen, name: 'Bea' } });
  });

  it('no renombra con un nombre no válido', () => {
    expect(renameTraveler(profile(), '').ok).toBe(false);
  });

  it('sustituye las notificaciones vistas por las pendientes actuales, sin duplicados', () => {
    const first = markNotificationsSeen(profile(), ['a', 'b']);
    expect(markNotificationsSeen(first, ['b', 'c', 'c']).seenNotifications).toEqual(['b', 'c']);
  });

  it('calcula dos iniciales como el legacy getInitials (m4)', () => {
    expect(getInitials('Ana María')).toBe('AM');
    expect(getInitials('  Juan   Carlos  Pérez ')).toBe('JC');
    expect(getInitials('Lucía')).toBe('LU');
    expect(getInitials('A')).toBe('A');
    expect(getInitials('   ')).toBe('V');
    expect(getInitials(null)).toBe('V');
  });
});
