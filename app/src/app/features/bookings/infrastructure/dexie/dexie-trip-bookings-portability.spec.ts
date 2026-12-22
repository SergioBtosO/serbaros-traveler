import { Injector } from '@angular/core';
import type { StopId } from '@/shared/kernel/domain/ids';
import { BookingGateRepository, BookingItemRepository } from '../../application/booking-ports';
import { activityKey } from '../../domain/booking-people';
import { fixtureUuid, STOP_A, TRIP } from '../../testing/booking-fixtures';
import { sampleItem } from '../../testing/booking-repositories.contract';
import {
  InMemoryBookingGateRepository,
  InMemoryBookingItemRepository,
} from '../../testing/in-memory-bookings';
import {
  RepositoryExportTripBookings,
  RepositoryRestoreTripBookings,
} from './dexie-trip-bookings-portability';

function setup() {
  const items = new InMemoryBookingItemRepository();
  const injector = Injector.create({
    providers: [
      { provide: BookingGateRepository, useValue: new InMemoryBookingGateRepository() },
      { provide: BookingItemRepository, useValue: items },
      { provide: RepositoryExportTripBookings, useClass: RepositoryExportTripBookings },
      { provide: RepositoryRestoreTripBookings, useClass: RepositoryRestoreTripBookings },
    ],
  });
  return {
    items,
    exporter: injector.get(RepositoryExportTripBookings),
    restorer: injector.get(RepositoryRestoreTripBookings),
  };
}

const activity = (n: number, stop: StopId = STOP_A) => ({
  ...sampleItem(n),
  category: 'activities' as const,
  sourceKey: activityKey(stop),
  source: null,
});

async function exportedActivities() {
  const { items, exporter } = setup();
  await items.save(activity(1));
  await items.save(activity(2));
  return (await exporter.execute(TRIP))!;
}

describe('RepositoryRestoreTripBookings', () => {
  it('conserva las partidas que comparten sourceKey: varias actividades de una misma parada', async () => {
    const data = await exportedActivities();
    const { items, restorer } = setup();

    const conformed = restorer.conform(TRIP, data);
    expect(conformed.skipped).toBe(0);
    expect(conformed.data).toEqual(data);

    await restorer.execute(TRIP, data);
    expect(await items.listByTrip(TRIP)).toEqual([activity(1), activity(2)]);
  });

  it('descarta y cuenta la partida con id repetido, aunque su sourceKey sea otra', async () => {
    const data = await exportedActivities();
    const [first, second] = data.items;
    const repeated = { ...second!, id: first!.id, sourceKey: `activity_${fixtureUuid(202)}` };
    const { items, restorer } = setup();

    const conformed = restorer.conform(TRIP, { ...data, items: [first!, repeated] });
    expect(conformed.skipped).toBe(1);
    expect(conformed.data?.items).toEqual([first]);

    await expect(restorer.execute(TRIP, { ...data, items: [first!, repeated] })).rejects.toThrow();
    expect(await items.listByTrip(TRIP)).toEqual([]);
  });
});
