import type { AgendaEntryId, BookingItemId, RouteId, StopId } from '@/shared/kernel/domain/ids';
import {
  parseScheduleItemKey,
  serializeScheduleItemKey,
  type ScheduleItemKey,
} from './schedule-item-key';

const r = 'r1' as RouteId;
const s = 's1' as StopId;

describe('ScheduleItemKey', () => {
  it.each<[ScheduleItemKey, string]>([
    [{ kind: 'leg', routeId: r, stopId: s }, 'leg:r1:s1'],
    [{ kind: 'night', routeId: r, stopId: s, nightIndex: 2 }, 'night:r1:s1:2'],
    [{ kind: 'booking', bookingItemId: 'b1' as BookingItemId }, 'booking:b1'],
    [{ kind: 'entry', entryId: 'e1' as AgendaEntryId }, 'entry:e1'],
  ])('%o se guarda como %s y se lee igual', (key, text) => {
    expect(serializeScheduleItemKey(key)).toBe(text);
    expect(parseScheduleItemKey(text)).toEqual(key);
  });

  it.each(['', 'leg:r1', 'night:r1:s1:x', 'booking:b1:x', 'hotel_s1_0', 'otro:a'])(
    'rechaza %s',
    (text) => expect(parseScheduleItemKey(text)).toBeNull(),
  );
});
