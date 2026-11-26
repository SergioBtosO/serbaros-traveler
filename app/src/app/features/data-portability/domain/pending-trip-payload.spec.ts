import { EDGE_CASES, FIXTURES } from '../testing/legacy-fixtures';
import { countTrip, type PortableTrip } from './portable-trip';
import { mergePendingPayload, splitPendingPayload } from './pending-trip-payload';

/** Viajes normalizados mínimos a partir de los fixtures, sin pasar por el ACL (dominio puro). */
const trips = (): PortableTrip[] =>
  [...FIXTURES.multitripV4.trips, ...EDGE_CASES.integranteHuerfano.trips].map(
    (t) => structuredClone(t) as unknown as PortableTrip,
  );

describe('Payload pendiente por viaje (B1, opción A)', () => {
  it('separar y volver a unir devuelve exactamente el viaje original', () => {
    for (const trip of trips()) {
      const { core, pending } = splitPendingPayload(trip);
      expect(mergePendingPayload(core, pending)).toEqual(trip);
    }
  });

  it('el núcleo V1 no lleva reservas, pagos, agenda, bitácora ni portada; el payload sí', () => {
    const trip = trips()[0]!;
    const { core, pending } = splitPendingPayload(trip);
    const c = countTrip(core);
    expect([
      c.bookingItems,
      c.payments,
      c.contributions,
      c.agendaEntries,
      c.history,
      c.attachments,
    ]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(core.routes).toEqual(trip.routes);
    expect(core.tripMeta.travelers).toEqual(trip.tripMeta.travelers);
    expect(pending.tripId).toBe(trip.id);
    expect(pending.booking.items.length).toBe(trip.booking.items.length);
    expect(pending.coverImage).toBe(trip.tripMeta.coverImage);
  });

  it('sin payload, el núcleo se devuelve tal cual; con el payload de otro viaje, falla', () => {
    const [a, b] = trips() as [PortableTrip, PortableTrip];
    const split = splitPendingPayload(a);
    expect(mergePendingPayload(split.core, null)).toBe(split.core);
    expect(() => mergePendingPayload(split.core, splitPendingPayload(b).pending)).toThrow();
  });
});
