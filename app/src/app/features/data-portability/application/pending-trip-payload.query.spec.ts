import type { PendingTripPayload } from '../domain/pending-trip-payload';
import { GetPendingTripPayloadQuery } from './pending-trip-payload.query';
import { PendingTripPayloadStore } from './pending-trip-payload-store';

class MapStore extends PendingTripPayloadStore {
  constructor(private readonly rows: Map<string, PendingTripPayload>) {
    super();
  }
  async get(tripId: string) {
    return this.rows.get(tripId) ?? null;
  }
  async list() {
    return [...this.rows.values()];
  }
}

describe('GetPendingTripPayloadQuery (B1)', () => {
  it('devuelve el payload del viaje o null si no hay', async () => {
    const payload = { tripId: 't1', payloadVersion: 1 } as PendingTripPayload;
    const query = new GetPendingTripPayloadQuery(new MapStore(new Map([['t1', payload]])));
    expect(await query.execute('t1')).toBe(payload);
    expect(await query.execute('t2')).toBeNull();
  });
});
