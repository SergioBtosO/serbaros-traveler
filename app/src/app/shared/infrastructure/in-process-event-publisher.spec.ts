import { InProcessEventPublisher } from './in-process-event-publisher';

interface Ping {
  readonly type: 'Ping';
  readonly n: number;
}

describe('InProcessEventPublisher', () => {
  it('entrega el evento a sus manejadores en orden de suscripción', async () => {
    const bus = new InProcessEventPublisher();
    const seen: string[] = [];
    bus.subscribe<Ping>('Ping', async (e) => void seen.push(`a${e.n}`));
    bus.subscribe<Ping>('Ping', async (e) => void seen.push(`b${e.n}`));
    bus.subscribe('Otro', async () => void seen.push('otro'));
    await bus.publish({ type: 'Ping', n: 1 } as Ping);
    expect(seen).toEqual(['a1', 'b1']);
  });

  it('la baja deja de entregar y un evento sin manejadores no falla', async () => {
    const bus = new InProcessEventPublisher();
    const seen: number[] = [];
    const off = bus.subscribe<Ping>('Ping', async (e) => void seen.push(e.n));
    off();
    await expect(bus.publish({ type: 'Ping', n: 2 } as Ping)).resolves.toBeUndefined();
    expect(seen).toEqual([]);
  });

  it('propaga el error del manejador para que el emisor deshaga su transacción', async () => {
    const bus = new InProcessEventPublisher();
    bus.subscribe('Ping', async () => {
      throw new Error('fallo');
    });
    await expect(bus.publish({ type: 'Ping' })).rejects.toThrow('fallo');
  });
});
