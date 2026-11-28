import { tripReadiness } from './trip-readiness';

const eur = (amount: number) => ({ amountMinor: amount * 100, currency: 'EUR' as const });

describe('Preparación del viaje 0/3 (RN-09)', () => {
  it('ruta con 2 paradas, presupuesto mayor que 0 y algún confirmado', () => {
    expect(tripReadiness({ stops: 0, perPerson: eur(0), confirmed: 0 })).toEqual({
      route: false,
      budget: false,
      members: false,
      ready: 0,
    });
    expect(tripReadiness({ stops: 1, perPerson: eur(10), confirmed: 0 }).ready).toBe(1);
    expect(tripReadiness({ stops: 2, perPerson: eur(10), confirmed: 1 })).toEqual({
      route: true,
      budget: true,
      members: true,
      ready: 3,
    });
  });
});
