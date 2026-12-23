import shared from '../../../docs/testing/casos-reservas-S10.json';
import type { BookingItem } from '@/features/bookings/domain/booking-item';
import { syncRouteToBookings } from '@/features/bookings/domain/route-to-booking-sync';
import { estimateBudget } from '@/features/planning/domain/budget-estimate';
import type { BudgetTier } from '@/features/planning/domain/plan-settings';
import type { Stop } from '@/features/planning/domain/stop';
import { StaticRateCatalog } from '@/features/planning/infrastructure/rates/static-rate-catalog';
import { GetTripPresenceQuery } from '@/features/trips/application/trip-presence.query';
import type { Trip } from '@/features/trips/domain/trip';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { BookingItemId, RouteId, TripId } from '@/shared/kernel/domain/ids';
import type { Money } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';

/**
 * Coste por persona, presencia y sincronización con la ruta: los casos que la app comparte con `api/`
 * (D-88, D-129), que los ejecuta en `RouteSyncCasesTest`. Formato en `docs/testing/casos-financieros-S10.md`.
 */
interface Scenario {
  readonly tier: BudgetTier;
  readonly currency: Currency;
  readonly membersMin: number;
  readonly stops: readonly {
    readonly id: string;
    readonly name: string;
    readonly es: string;
    readonly en: string;
    readonly lat: number;
    readonly lon: number;
    readonly nights: number;
    readonly mode: TransportMode;
    readonly connected: boolean;
    readonly lodging: Money | null;
    readonly leg: Money | null;
  }[];
  readonly origins: Trip['origins'];
  readonly members: readonly {
    readonly id: string;
    readonly status: string;
    readonly join: string | null;
    readonly leave: string | null;
    readonly origin: string | null;
  }[];
}

interface SyncCase {
  readonly first: Scenario;
  readonly added: readonly unknown[];
  readonly changes: readonly (null | {
    readonly status?: 'reserved';
    readonly manuallyEdited?: true;
    readonly title?: string;
    readonly notes?: string;
    readonly deleted?: true;
    readonly receipt?: true;
  })[];
  readonly second: Scenario;
  readonly addMissing: boolean;
  readonly again: {
    readonly added: readonly unknown[];
    readonly recalculated: readonly unknown[];
    readonly removed: readonly string[];
  };
}

const cases = (shared as unknown as { cases: readonly SyncCase[] }).cases;
const tripId = 'viaje' as TripId;
const rates = new StaticRateCatalog();

async function sync(scenario: Scenario, existing: readonly BookingItem[], addMissing: boolean) {
  const stops = scenario.stops.map((s) => ({
    id: s.id,
    place: {
      name: s.name.trim(),
      countryNameEs: s.es,
      countryNameEn: s.en,
      countryKey: null,
      point: { lat: s.lat, lon: s.lon },
    },
    nights: s.nights,
    transportFromPrev: s.mode,
    connectedFromPrev: s.connected,
    customRates: {
      ...(s.lodging ? { lodging: s.lodging } : {}),
      ...(s.leg ? { leg: s.leg } : {}),
    },
  })) as unknown as readonly Stop[];
  const estimate = estimateBudget(stops, scenario.currency, {
    stop: (s) => rates.stopRates(s.place, scenario.tier),
    leg: (from, to) => rates.legRates(from.place, to.place, to.transportFromPrev, scenario.tier),
  });
  const trip = {
    definition: { membersMin: scenario.membersMin, dates: { start: null, end: null } },
    origins: scenario.origins,
    members: scenario.members.map((m) => ({
      id: m.id,
      name: 'X',
      status: m.status,
      color: '#000',
      livesIn: m.origin ?? 'none',
      itinerary: { joinStopId: m.join, leaveStopId: m.leave },
    })),
  } as unknown as Trip;
  const people = await new GetTripPresenceQuery({ execute: async () => trip }).execute(
    tripId,
    stops.map((s) => ({ id: s.id, name: s.place.name })),
  );
  let next = 0;
  return syncRouteToBookings({
    tripId,
    plan: {
      routeId: 'ruta' as RouteId,
      routeName: 'Ruta',
      currency: scenario.currency,
      stops: stops.map((s, i) => {
        const cost = estimate.stops[i]!;
        return {
          id: s.id,
          name: s.place.name,
          nights: s.nights,
          transportFromPrev: s.transportFromPrev,
          connectedFromPrev: s.connectedFromPrev,
          lodgingPerPerson: cost.lodging,
          foodPerPerson: cost.food,
          legPerPerson: cost.leg?.connected ? cost.leg.cost : null,
        };
      }),
    },
    people: people!,
    existing,
    addMissing,
    newId: () => `partida-${existing.length + next++}` as BookingItemId,
    at: '2026-12-23T00:00:00.000Z' as Instant,
  });
}

const shown = (items: readonly BookingItem[]) =>
  items.map((i) => ({
    key: i.sourceKey,
    title: i.title,
    cost: i.cost,
    location: i.location,
    notes: i.notes,
    participants: i.participants.ids,
    payer: i.payer.kind === 'member' ? i.payer.memberId : null,
  }));

describe('Casos de reservas compartidos con api/ (D-88)', () => {
  it.each(cases.map((c, index) => [index + 1, c] as const))('caso %i', async (_, c) => {
    const first = await sync(c.first, [], true);
    expect(shown(first.added)).toEqual(c.added);

    const existing = first.added.flatMap((item, i) => {
      const { deleted, receipt, ...patch } = c.changes[i] ?? {};
      if (deleted) return [];
      return [
        { ...item, ...patch, ...(receipt ? { receipt: { fileId: 'recibo' } } : {}) } as BookingItem,
      ];
    });
    const again = await sync(c.second, existing, c.addMissing);
    expect(shown(again.added)).toEqual(c.again.added);
    expect(shown(again.recalculated)).toEqual(c.again.recalculated);
    expect(again.removed.map((id) => existing.find((i) => i.id === id)?.sourceKey)).toEqual(
      c.again.removed,
    );
  });
});
