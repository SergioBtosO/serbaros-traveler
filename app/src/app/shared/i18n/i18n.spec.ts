import { domainError } from '@/shared/kernel/domain/domain-error';
import { shortDate } from './dates';
import { defineTexts, plural } from './define-texts';
import { accountErrorText, actionFailedText, attachmentErrorText, errorText } from './error-texts';
import { activeLanguage, activeLocale } from './language';

const use = (lang: string) => (document.documentElement.lang = lang);

describe('idioma de la página', () => {
  afterEach(() => use(''));

  it('sale de <html lang>; lo que no se admite es español', () => {
    for (const lang of ['', 'es', 'fr']) {
      use(lang);
      expect(activeLanguage()).toBe('es');
    }
    use('en');
    expect([activeLanguage(), activeLocale()]).toEqual(['en', 'en-GB']);
  });

  it('un diccionario da los textos del idioma activo', () => {
    const texts = defineTexts(
      { title: 'Viajes', hi: (name: string) => `Hola, ${name}` },
      { title: 'Trips', hi: (name) => `Hello, ${name}` },
    );
    expect(texts().hi('Ana')).toBe('Hola, Ana');
    use('en');
    expect([texts().title, texts().hi('Ana')]).toEqual(['Trips', 'Hello, Ana']);
  });

  it('si a un idioma le falta o le sobra una clave, no compila', () => {
    // @ts-expect-error falta `close`
    defineTexts({ title: 'Viajes', close: 'Cerrar' }, { title: 'Trips' });
    // @ts-expect-error sobra `open`
    defineTexts({ title: 'Viajes' }, { title: 'Trips', open: 'Open' });
    // @ts-expect-error falta un elemento de la lista
    defineTexts({ list: ['uno', 'dos'] }, { list: ['one'] });
    expect.assertions(0);
  });

  it('un día del viaje: sin ambigüedad en inglés', () => {
    expect(shortDate('2027-04-12')).toBe('12/04/2027');
    use('en');
    expect(shortDate('2027-04-12')).toBe('12 Apr 2027');
  });

  it('el plural y los millares siguen al idioma', () => {
    const night = { one: 'night', other: 'nights' };
    expect([0, 1, 2, 12000].map((n) => plural('en', n, night))).toEqual([
      '0 nights',
      '1 night',
      '2 nights',
      '12,000 nights',
    ]);
    expect(plural('es', 12000, { one: 'noche', other: 'noches' })).toBe('12.000 noches');
  });
});

describe('textos de error', () => {
  afterEach(() => use(''));
  const offline = domainError('ACCOUNT_OFFLINE', 'Sin conexión.');
  const other = domainError('TRIP_X', 'Otro fallo.');

  it('en español se enseña el mensaje que trae el error', () => {
    expect([errorText(offline), errorText(other)]).toEqual(['Sin conexión.', 'Otro fallo.']);
    expect(accountErrorText(other)).toBeNull();
  });

  it('en inglés se traduce por código, y uno desconocido nunca sale en español', () => {
    use('en');
    expect(accountErrorText(offline)).toContain('need a connection');
    expect(errorText(other)).toBe('Something went wrong. Please try again.');
    expect(accountErrorText(other)).toBeNull();
    expect(actionFailedText()).toBe('The action could not be completed.');
    expect(attachmentErrorText('FILE_TOO_LARGE', 'receipt')).toContain('larger than 5 MB');
  });
});
