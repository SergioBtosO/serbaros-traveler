import { EARTH_RADIUS_KM, haversineKm, type GeoPoint } from '@/shared/kernel/domain/geo-point';
import { CAR_THRESHOLD_KM, suggestTransport, TRAIN_THRESHOLD_KM } from './stop';

/** Punto sobre el ecuador a `km` del origen (0, 0). */
const KM_PER_DEGREE = (Math.PI / 180) * EARTH_RADIUS_KM;
const origin: GeoPoint = { lat: 0, lon: 0 };
const atKm = (km: number): GeoPoint => ({ lat: 0, lon: km / KM_PER_DEGREE });

describe('suggestTransport (RN-27, D-65)', () => {
  it('los umbrales son 90 km (auto) y 450 km (tren)', () => {
    expect(CAR_THRESHOLD_KM).toBe(90);
    expect(TRAIN_THRESHOLD_KM).toBe(450);
  });

  it('el helper coloca los puntos a la distancia pedida', () => {
    expect(haversineKm(origin, atKm(450))).toBeCloseTo(450, 6);
  });

  it.each([
    [0, 'car'],
    [89.9, 'car'],
    [90.1, 'train'],
    [300, 'train'],
    [449.9, 'train'],
    [450.1, 'plane'],
    [2000, 'plane'],
  ] as const)('a %s km de la parada anterior sugiere %s', (km, mode) => {
    expect(suggestTransport(origin, atKm(km))).toBe(mode);
  });

  it('sin parada anterior sugiere avión', () => {
    expect(suggestTransport(null, atKm(10))).toBe('plane');
  });
});
