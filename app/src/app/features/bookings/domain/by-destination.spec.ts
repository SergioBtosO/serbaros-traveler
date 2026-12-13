import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { BookingItemId, StopId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import type { BookingItem } from './booking-item';
import { activityKey, legKey, lodgingKey } from './booking-people';
import type { BookingSourceKey } from './booking-vocabulary';
import { groupByDestination, ungroupedItems } from './by-destination';
import type { BookingRouteStop } from './route-to-booking-sync';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const S0 = uuid(201) as StopId;
const S1 = uuid(202) as StopId;
const zero = { amountMinor: 0, currency: 'EUR' as const };
const stop = (id: StopId, name: string, connectedFromPrev = true): BookingRouteStop => ({
  id,
  name,
  nights: 2,
  transportFromPrev: 'train',
  connectedFromPrev,
  lodgingPerPerson: zero,
  foodPerPerson: zero,
  legPerPerson: null,
});
let n = 0;
const item = (patch: Partial<BookingItem>): BookingItem => ({
  id: uuid(900 + ++n) as BookingItemId,
  tripId: uuid(1) as TripId,
  category: 'lodging',
  title: 'x',
  status: 'pending',
  cost: zero,
  payer: { kind: 'none' },
  participants: { mode: 'auto', ids: [] },
  startDate: null,
  endDate: null,
  location: '',
  code: '',
  url: null,
  notes: '',
  sourceKey: null,
  source: null,
  routeStopRef: null,
  manuallyEdited: false,
  meta: newMetadata('2026-11-28T10:00:00.000Z' as Instant),
  ...patch,
});

describe('Por destino (P20)', () => {
  const stops = [stop(S0, 'Madrid'), stop(S1, 'Roma')];

  it('cruza por clave, por parada y, sin vínculo, por nombre', () => {
    const hotel = item({ sourceKey: lodgingKey(S1), routeStopRef: S1 });
    const tour = item({ category: 'activities', sourceKey: activityKey(S0) });
    const byName = item({ category: 'food', location: 'Cena en Roma' });
    const train = item({ category: 'transport', sourceKey: legKey(S0, S1) });
    const ferry = item({ category: 'transport', title: 'Ferry madrid - ROMA' });
    const legacyOwnLeg = item({
      category: 'transport',
      sourceKey: 'ownleg_arr_x' as BookingSourceKey,
      title: 'Avión',
    });
    const groups = groupByDestination(stops, [hotel, tour, byName, train, ferry, legacyOwnLeg]);
    expect(groups[0]!.leg).toBeNull();
    expect(groups[0]!.items).toEqual([tour]);
    expect(groups[1]!.items).toEqual([hotel, byName]);
    expect(groups[1]!.leg?.items).toEqual([train, ferry]);
  });

  it('un tramo cortado no tiene bloque', () => {
    expect(groupByDestination([stop(S0, 'A'), stop(S1, 'B', false)], [])[1]!.leg).toBeNull();
  });

  it('ungroupedItems recoge Comida u Otros sin ciudad del viaje y excluye los ya agrupados', () => {
    const hotel = item({ sourceKey: lodgingKey(S1), routeStopRef: S1 });
    const foodWithCity = item({ category: 'food', location: 'Roma' });
    const foodNoCity = item({ category: 'food', title: 'Supermercado', location: 'Aeropuerto' });
    const otherNoCity = item({ category: 'other', title: 'Seguro médico', location: '' });
    const all = [hotel, foodWithCity, foodNoCity, otherNoCity];
    const groups = groupByDestination(stops, all);
    expect(ungroupedItems(groups, all)).toEqual([foodNoCity, otherNoCity]);
  });
});
