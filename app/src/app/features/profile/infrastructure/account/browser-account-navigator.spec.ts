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

  it('al salir añade la marca sin perder lo que ya lleva la dirección', () => {
    const visited: string[] = [];
    const win = { location: { assign: (url: string) => visited.push(url) } };
    new BrowserAccountNavigator(win as unknown as Window).leave(
      'https://acceso.example/fin?client_id=app&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A4200%2F',
    );
    const url = new URL(visited[0]!);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'app',
      post_logout_redirect_uri: 'http://localhost:4200/',
      state: 'salida',
    });
  });

  it.each([
    ['?state=salida', true],
    ['', false],
    ['?state=otra', false],
  ])('con «%s», vuelve del proveedor: %s', (search, expected) => {
    const win = { location: { search }, document: { referrer: 'https://acceso.example/' } };
    expect(new BrowserAccountNavigator(win as unknown as Window).cameBack()).toBe(expected);
  });
});
