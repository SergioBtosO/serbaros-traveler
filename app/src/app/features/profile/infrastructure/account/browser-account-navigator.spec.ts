import { BrowserAccountNavigator } from './browser-account-navigator';

const at = (pathname: string) =>
  new BrowserAccountNavigator({ location: { pathname } } as unknown as Window).returnTo();

describe('BrowserAccountNavigator', () => {
  // Mismos casos que admite `ReturnTo` en la API (07, §2): lo demás llegaría a «Mis viajes».
  it.each(['/viajes', '/viajes/abc-1_2', '/viajes/abc/planificador/integrantes', '/perfil'])(
    'vuelve a %s',
    (path) => expect(at(path)).toBe(path),
  );
  it.each(['/', '/bienvenida', '/viajes/a/b1', '/viajes/a/b/c/d', '//otro.example', '/otra'])(
    '%s no vale para volver',
    (path) => expect(at(path)).toBe('/viajes'),
  );
});
