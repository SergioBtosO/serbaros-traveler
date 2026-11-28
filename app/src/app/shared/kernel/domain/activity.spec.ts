import { isActivityCategory, memberRef, renderActivityText } from './activity';

describe('Bitácora · texto (RN-10, ADR-007)', () => {
  const ANA = '00000000-0000-4000-8000-0000000000a1';
  const GONE = '00000000-0000-4000-8000-0000000000a2';

  it('cita a los integrantes por id y pone su nombre al leer', () => {
    const text = `Nuevo integrante añadido: ${memberRef(ANA)}; antes, ${memberRef(GONE)}`;
    expect(text).not.toContain('Ana');
    expect(renderActivityText(text, (id) => (id === ANA ? 'Ana' : null))).toBe(
      'Nuevo integrante añadido: Ana; antes, un integrante',
    );
  });

  it('las siete categorías del legacy', () => {
    expect(isActivityCategory('route')).toBe(true);
    expect(isActivityCategory('balance')).toBe(true);
    expect(isActivityCategory('otra')).toBe(false);
  });
});
