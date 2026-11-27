import { ImportTripPlan, type TripPlan } from '@/features/planning/public-api';
import { ImportTrip, type Trip } from '@/features/trips/public-api';
import { SequentialIdGenerator } from '@/shared/kernel/testing/sequential-id-generator';
import type { Instant } from '@/shared/kernel/domain/time';
import { prepareTrips } from '../../application/trip-preparation';
import type { ImportWarning } from '../../domain/import-plan';
import { countTrip, type PortableTrip } from '../../domain/portable-trip';
import { EDGE_CASES, FIXTURES, NOW } from '../../testing/legacy-fixtures';
import { JsonLegacyFormatReader } from '../legacy-format/json-legacy-format-reader';
import { fromDomain, toDomain } from './portable-trip-mapper';

const AT = NOW as Instant;
const reader = new JsonLegacyFormatReader();

/** Viajes de un fixture, normalizados por el ACL y con UUID nuevos (como en una importación). */
async function uuidTrips(fixture: unknown): Promise<readonly PortableTrip[]> {
  const parsed = reader.parseFile(JSON.stringify(fixture), NOW);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const ids = new SequentialIdGenerator();
  const prepared = await prepareTrips(parsed.value.trips, { kind: 'fresh', ids }, () => null);
  return prepared.trips;
}

/** Puertas reales de las invariantes de V1: lanzan si el agregado no es válido. */
const saved: { trips: Trip[]; plans: TripPlan[] } = { trips: [], plans: [] };
const importTrip = new ImportTrip({ save: async (t: Trip) => void saved.trips.push(t) } as never);
const importPlan = new ImportTripPlan({
  save: async (p: TripPlan) => void saved.plans.push(p),
} as never);

const conform = (trip: PortableTrip, warnings: ImportWarning[] = []) => {
  const d = toDomain(trip, AT, warnings);
  return { ...d, portable: fromDomain(d.trip, d.plan, d.pending) };
};

const sources: [string, unknown][] = [
  ['multitrip-v4', FIXTURES.multitripV4],
  ['export-unificado', FIXTURES.exportUnificado],
  ['un viaje v3', FIXTURES.exportUnViajeV3],
  ['integrante-huerfano-pagador', EDGE_CASES.integranteHuerfano],
  ['portada-placeholder', EDGE_CASES.portadaPlaceholder],
  ['moneda-cop', EDGE_CASES.monedaCop],
  ['fechas-sin-regreso', EDGE_CASES.fechasSinRegreso],
  ['viaje-sin-rutas', EDGE_CASES.viajeSinRutas],
  ['formato-v30-origenes', EDGE_CASES.formatoV30],
];

describe('Mapeo portable ↔ Trip/TripPlan (B1, ADR-018, C11)', () => {
  for (const [name, fixture] of sources) {
    it(`${name}: Trip y TripPlan válidos para V1, sin pérdida y estable`, async () => {
      for (const trip of await uuidTrips(fixture)) {
        const first = conform(trip);
        await expect(importTrip.execute(first.trip)).resolves.toBeUndefined();
        await expect(importPlan.execute(first.plan)).resolves.toBeUndefined();
        // Sin pérdida: los recuentos (paradas, integrantes, reservas, pagos, agenda…) se conservan.
        expect(countTrip(first.portable)).toEqual(countTrip(trip));
        // Estable: conformar lo ya conformado no cambia nada.
        expect(conform(first.portable).portable).toEqual(first.portable);
      }
    });
  }

  it('viaje A: lo que V1 aún no modela va al payload; ruta en edición ≠ ruta de agenda', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const { trip, plan, pending, portable } = conform(a!);
    expect(plan.routes).toHaveLength(3);
    expect(plan.editingRouteId).not.toBe(plan.agendaRouteId);
    expect(trip.members).toHaveLength(4);
    expect(trip.groups).toEqual([]);
    expect(pending.booking.items.length).toBe(a!.booking.items.length);
    expect(pending.agenda).toEqual(a!.agenda);
    expect(portable.booking).toEqual(a!.booking);
    expect(portable.tripMeta.coverImage).toBe(a!.tripMeta.coverImage);
  });

  it('C11: joinCity/leaveCity pasan a StopId de la ruta de agenda y vuelven como nombre', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const warnings: ImportWarning[] = [];
    const { trip, plan, portable } = conform(a!, warnings);
    const agenda = plan.routes.find((r) => r.id === plan.agendaRouteId)!;
    const withJoin = trip.members.filter((m) => m.itinerary.joinStopId !== null);
    expect(withJoin.length).toBeGreaterThan(0);
    for (const m of withJoin) {
      expect(agenda.stops.some((s) => s.id === m.itinerary.joinStopId)).toBe(true);
    }
    const original = a!.tripMeta.travelers.filter((t) => t.joinCity !== '');
    for (const t of original) {
      const back = portable.tripMeta.travelers.find((x) => x.id === t.id)!;
      expect(back.joinCity.toLowerCase()).toBe(t.joinCity.toLowerCase());
    }
  });

  it('ADR-018: importes a céntimos con half-even y aviso de redondeo', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const trip: PortableTrip = {
      ...a!,
      tripMeta: {
        ...a!.tripMeta,
        estimatedBudget: { scope: 'group', amount: 1234.565, currency: 'EUR' },
      },
    };
    const warnings: ImportWarning[] = [];
    const { trip: domain, portable } = conform(trip, warnings);
    expect(domain.definition.budgetGoal?.amount).toEqual({ amountMinor: 123456, currency: 'EUR' });
    expect(portable.tripMeta.estimatedBudget.amount).toBe(1234.56);
    expect(warnings.map((w) => w.code)).toContain('AMOUNT_ROUNDED');
  });

  it('ajusta con aviso lo que V1 no admite: fin antes del inicio, rol y color desconocidos', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const [first, ...rest] = a!.tripMeta.travelers;
    const trip: PortableTrip = {
      ...a!,
      tripMeta: {
        ...a!.tripMeta,
        startDate: '2027-05-10',
        endDate: '2027-05-01',
        travelers: [{ ...first!, role: 'Capitana', color: 'rojo' }, ...rest],
      },
    };
    const warnings: ImportWarning[] = [];
    const { trip: domain } = conform(trip, warnings);
    await expect(importTrip.execute(domain)).resolves.toBeUndefined();
    expect(domain.definition.dates.end).toBeNull();
    expect(domain.members[0]).toMatchObject({ role: 'traveler', color: '#22d3ee' });
    expect(warnings.filter((w) => w.code === 'VALUE_DEFAULTED').length).toBeGreaterThanOrEqual(3);
  });

  it('m2 (pendiente del PO): una parada fuera de rango se omite con aviso', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const route = a!.routes[0]!;
    const broken: PortableTrip = {
      ...a!,
      routes: [
        {
          ...route,
          pinnedCities: [{ ...route.pinnedCities[0]!, lat: 123 }, ...route.pinnedCities.slice(1)],
        },
        ...a!.routes.slice(1),
      ],
    };
    const warnings: ImportWarning[] = [];
    const { plan } = conform(broken, warnings);
    expect(plan.routes[0]!.stops).toHaveLength(route.pinnedCities.length - 1);
    expect(warnings.map((w) => w.code)).toContain('STOP_WITHOUT_COORDINATES');
  });

  it('m4: toPaintedCountries descarta claves inseguras como __proto__ con aviso', async () => {
    const [a] = await uuidTrips(FIXTURES.multitripV4);
    const unsafeCountries = JSON.parse(
      '{"__proto__":{"color":"#000000","category":"visited","nameEs":"X","nameEn":"X"},"ES":{"color":"#10b981","category":"visited","nameEs":"España","nameEn":"Spain"}}',
    ) as PortableTrip['selectedCountries'];
    const trip: PortableTrip = { ...a!, selectedCountries: unsafeCountries };
    const warnings: ImportWarning[] = [];
    const domain = toDomain(trip, AT, warnings);
    expect(Object.keys(domain.plan.paintedCountries)).toEqual(['ES']);
    expect(warnings.map((w) => w.code)).toContain('UNSAFE_KEY_DROPPED');
  });
});
