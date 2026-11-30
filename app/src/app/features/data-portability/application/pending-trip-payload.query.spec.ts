import type { PendingTripPayload } from '../domain/pending-trip-payload';
import { GetPendingTripPayloadQuery } from './pending-trip-payload.query';
import { InMemoryPendingTripPayloadStore } from '../testing/in-memory-portability-doubles';

describe('GetPendingTripPayloadQuery (B1)', () => {
  it('devuelve el payload del viaje o null si no hay', async () => {
    const payload = { tripId: 't1', payloadVersion: 1 } as PendingTripPayload;
    const query = new GetPendingTripPayloadQuery(
      new InMemoryPendingTripPayloadStore(new Map([['t1', payload]])),
    );
    expect(await query.execute('t1')).toBe(payload);
    expect(await query.execute('t2')).toBeNull();
  });
});
