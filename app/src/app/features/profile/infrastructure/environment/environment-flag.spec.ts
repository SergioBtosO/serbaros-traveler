import { EnvironmentFlag } from './environment-flag';

const answering = (body: string, status = 200) =>
  vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;

describe('EnvironmentFlag', () => {
  it('solo un `true` literal lo enciende; si falta, está apagado', async () => {
    const read = (body: string) => new EnvironmentFlag('x', answering(body)).enabled();
    expect(await read('{"x":true}')).toBe(true);
    expect(await read('{"x":false}')).toBe(false);
    expect(await read('{"x":"true"}')).toBe(false);
    expect(await read('{}')).toBe(false);
  });

  it('si no se puede leer, no se sabe: null', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await new EnvironmentFlag('x', down).enabled()).toBeNull();
    expect(await new EnvironmentFlag('x', answering('', 503)).enabled()).toBeNull();
    expect(await new EnvironmentFlag('x', answering('<html>')).enabled()).toBeNull();
  });

  it('pregunta una sola vez', async () => {
    const fetchFn = answering('{"x":true}');
    const flag = new EnvironmentFlag('x', fetchFn);
    await Promise.all([flag.enabled(), flag.enabled()]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
