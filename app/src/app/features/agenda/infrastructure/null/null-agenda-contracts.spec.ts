import type { TripId } from '@/shared/kernel/domain/ids';
import { NullGetAgendaSummariesQuery } from './null-agenda-contracts';

describe('Adaptadores nulos de agenda (arranque de S05)', () => {
  it('responden una agenda vacía por viaje', async () => {
    const t1 = 't1' as TripId;
    expect(await new NullGetAgendaSummariesQuery().execute([t1])).toEqual([
      { tripId: t1, entries: 0, experiences: 0 },
    ]);
  });
});
