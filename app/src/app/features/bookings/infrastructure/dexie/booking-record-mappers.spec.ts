import { sampleItem } from '../../testing/booking-repositories.contract';
import { toBookingItem, toBookingItemRecord } from './booking-record-mappers';

describe('Mapper de partidas: tasa aplicada (D-48)', () => {
  const rate = { tableVersion: 'legacy-2026-11', from: 'USD', to: 'EUR', rate: '100/108' } as const;

  it('guarda y lee la tasa aplicada sin cambiarla', () => {
    const item = { ...sampleItem(1), appliedRate: rate };
    expect(toBookingItem(toBookingItemRecord(item))).toEqual(item);
  });

  it('sin tasa (antes de S06), la partida se lee igual y sin tasa', () => {
    const item = sampleItem(2);
    const read = toBookingItem(toBookingItemRecord(item));
    expect(read).toEqual(item);
    expect(read && 'appliedRate' in read).toBe(false);
  });

  it('una tasa ilegible o de otra moneda se descarta sin perder la partida', () => {
    for (const bad of [
      { ...rate, rate: '1.08' },
      { ...rate, from: 'COP' },
      { ...rate, to: 'XXX' },
    ]) {
      const record = toBookingItemRecord({ ...sampleItem(3), appliedRate: bad as never });
      const read = toBookingItem(record);
      expect(read?.title).toBe('Hotel 3');
      expect(read?.appliedRate).toBeUndefined();
    }
  });
});
