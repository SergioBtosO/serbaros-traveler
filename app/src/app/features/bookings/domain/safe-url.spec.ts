import { parseSafeUrl } from './safe-url';

describe('SafeUrl (ADR-016)', () => {
  it('acepta http y https y recorta espacios', () => {
    expect(parseSafeUrl(' https://example.test/r?id=1 ')).toEqual({
      ok: true,
      value: 'https://example.test/r?id=1',
    });
    expect(parseSafeUrl('http://example.test').ok).toBe(true);
  });

  it('vacío es «sin enlace»', () => {
    expect(parseSafeUrl('   ')).toEqual({ ok: true, value: null });
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,hola',
    'ftp://example.test',
    'example.test',
    '//x',
  ])('rechaza %s', (value) => {
    const result = parseSafeUrl(value);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('BOOKING_URL_UNSAFE');
  });
});
