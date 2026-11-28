import type { TripId } from '@/shared/kernel/domain/ids';
import { AgendaRouteWork, HasAgendaRouteWorkQuery } from './agenda-route-work';

const tripId = 't1' as TripId;

describe('HasAgendaRouteWorkQuery (D-43)', () => {
  it('responde lo que dice el puerto', async () => {
    const work = { hasWork: async () => false } as AgendaRouteWork;
    expect(await new HasAgendaRouteWorkQuery(work).execute(tripId)).toBe(false);
  });

  it('si no se puede leer, pide confirmación (true)', async () => {
    const work = {
      hasWork: async () => {
        throw new Error('sin datos');
      },
    } as AgendaRouteWork;
    expect(await new HasAgendaRouteWorkQuery(work).execute(tripId)).toBe(true);
  });
});
