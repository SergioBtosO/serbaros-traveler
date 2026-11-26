import { LEGACY_KEYS } from '../../application/legacy-storage-reader';
import { toLegacyTrip } from '../../domain/backup-format';
import { agendaRoute, countTrip, type PortableTrip } from '../../domain/portable-trip';
import { EDGE_CASES, FIXTURES, NOW, raw } from '../../testing/legacy-fixtures';
import {
  JsonLegacyFormatReader,
  MIGRATED_TRIP_ID,
  MIGRATED_TRIP_TITLE,
} from './json-legacy-format-reader';

const reader = new JsonLegacyFormatReader();

function parseFile(value: unknown) {
  const result = reader.parseFile(raw(value), NOW);
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

const storage = (values: Partial<Record<string, unknown>>) =>
  Object.fromEntries(
    Object.values(LEGACY_KEYS).map((k) => [
      k,
      values[k] === undefined ? null : typeof values[k] === 'string' ? values[k] : raw(values[k]),
    ]),
  ) as Parameters<JsonLegacyFormatReader['parseStorage']>[0];

const codes = (warnings: readonly { code: string }[]) => warnings.map((w) => w.code);

describe('JsonLegacyFormatReader · detección de formato', () => {
  it('export unificado de producción: usa trips[] e ignora los 5 campos v3 (l. 11794)', () => {
    const parsed = parseFile(FIXTURES.exportUnificado);
    expect(parsed.format).toBe('unified-export-v4');
    expect(parsed.trips).toHaveLength(2);
    expect(parsed.activeTripId).toBe(FIXTURES.exportUnificado.activeTripId);
    expect(codes(parsed.warnings)).toContain('LEGACY_V3_IGNORED_IN_UNIFIED');
  });

  it('valor de multitrip v4 pegado como archivo', () => {
    const parsed = parseFile(FIXTURES.multitripV4);
    expect(parsed.format).toBe('multitrip-v4');
    expect(parsed.trips.map((t) => t.id)).toEqual(FIXTURES.multitripV4.trips.map((t) => t.id));
  });

  it('respaldo de un viaje v3: un solo viaje con su título', () => {
    const parsed = parseFile(FIXTURES.exportUnViajeV3);
    expect(parsed.format).toBe('single-trip-v3');
    expect(parsed.trips).toHaveLength(1);
    expect(parsed.trips[0]!.tripMeta.title).toBe(FIXTURES.exportUnViajeV3.tripMeta.title);
  });

  it('JSON no válido y formato no reconocido dan errores estables (l. 11847, 11866)', () => {
    const bad = reader.parseFile('{no es json', NOW);
    expect(!bad.ok && bad.error.code).toBe('IMPORT_JSON_INVALID');
    const unknown = reader.parseFile(raw({ foo: 1 }), NOW);
    expect(!unknown.ok && unknown.error.code).toBe('IMPORT_FORMAT_UNKNOWN');
    const array = reader.parseFile('[]', NOW);
    expect(!array.ok && array.error.code).toBe('IMPORT_FORMAT_UNKNOWN');
  });

  it('respaldo nativo de otra versión: error explícito', () => {
    const result = reader.parseFile(raw({ format: 'serbaros-traveler-backup', version: 9 }), NOW);
    expect(!result.ok && result.error.code).toBe('IMPORT_VERSION_UNSUPPORTED');
  });
});

describe('JsonLegacyFormatReader · normalización (punto fijo de normalizeTripObject)', () => {
  // Los fixtures v4 salen idénticos de `normalizeTripObject` (README de fixtures, «Verificación»):
  // leerlos y volver a la forma v4 tiene que dar exactamente el mismo valor (sin pérdida).
  const sources: [string, { trips: unknown[] }][] = [
    ['multitrip-v4', FIXTURES.multitripV4],
    ['export-unificado', FIXTURES.exportUnificado],
    ['integrante-huerfano-pagador', EDGE_CASES.integranteHuerfano],
    ['portada-placeholder', EDGE_CASES.portadaPlaceholder],
    ['moneda-cop', EDGE_CASES.monedaCop],
    ['fechas-sin-regreso', EDGE_CASES.fechasSinRegreso],
  ];
  for (const [name, fixture] of sources) {
    it(`${name}: v4 → modelo → v4 es la identidad, sin avisos de pérdida`, () => {
      const parsed = parseFile(fixture);
      expect(parsed.trips.map(toLegacyTrip)).toEqual(fixture.trips);
      const lossy = [
        'UNKNOWN_FIELDS_DROPPED',
        'ATTACHMENT_DROPPED',
        'URL_DROPPED',
        'VALUE_DEFAULTED',
      ];
      expect(codes(parsed.warnings).filter((c) => lossy.includes(c))).toEqual([]);
    });
  }

  it('viaje A: 3 rutas, ruta en edición ≠ ruta de agenda y pinnedCities = ruta de agenda', () => {
    const [a] = parseFile(FIXTURES.multitripV4).trips as [PortableTrip];
    const fixtureA = FIXTURES.multitripV4.trips[0]!;
    expect(a.routes).toHaveLength(3);
    expect(a.activeRouteId).not.toBe(a.agendaRouteId);
    expect(agendaRoute(a)!.pinnedCities).toEqual(fixtureA.pinnedCities);
    expect(countTrip(a).members).toBe(4);
  });

  it('viaje sin rutas: se normaliza a una ruta con las paradas de pinnedCities', () => {
    const parsed = parseFile(EDGE_CASES.viajeSinRutas);
    for (const trip of parsed.trips) {
      expect(trip.routes.length).toBeGreaterThanOrEqual(1);
      expect(trip.routes.some((r) => r.id === trip.agendaRouteId)).toBe(true);
      expect(trip.routes.some((r) => r.id === trip.activeRouteId)).toBe(true);
    }
    expect(codes(parsed.warnings)).toContain('ROUTES_MISSING');
    // Es normalizable de forma estable: leerlo dos veces da lo mismo (sin Date.now ni Math.random).
    expect(parseFile(EDGE_CASES.viajeSinRutas)).toEqual(parsed);
  });

  it('formato V30: grupos «Origen» y originCity sueltos pasan a orígenes (migrateV30Origins)', () => {
    const parsed = parseFile(EDGE_CASES.formatoV30);
    const trip = parsed.trips[0]!;
    const [graz, linz] = trip.tripMeta.origins;
    expect(trip.tripMeta.origins.map((o) => o.name)).toEqual(['Graz', 'Linz']);
    expect(graz).toMatchObject({ joinCity: 'Viena', leaveCity: 'Salzburgo', arrivalMode: 'train' });
    const lives = Object.fromEntries(trip.tripMeta.travelers.map((t) => [t.id, t.livesIn]));
    expect(lives).toEqual({
      trv_1805000000000_aa01: graz!.id,
      trv_1805000000000_aa02: '__dest__',
      trv_1805000000000_aa03: linz!.id,
    });
    expect(trip.booking.subgroups).toEqual([
      {
        id: 'sg_1805000000000_pa01',
        name: 'Pareja Ejemplo',
        types: ['Pareja'],
        memberIds: ['trv_1805000000000_aa02', 'trv_1805000000000_aa03'],
      },
    ]);
    expect(codes(parsed.warnings)).toContain('V30_ORIGINS_MIGRATED');
  });

  it('defaults de paradas v2: noches 0/2, avión y tramo conectado', () => {
    const parsed = reader.parseStorage(
      storage({ [LEGACY_KEYS.savedMapV2]: FIXTURES.savedMapV2 }),
      NOW,
    )!;
    const stops = parsed.trips[0]!.routes[0]!.pinnedCities;
    expect(stops.map((s) => [s.nights, s.transportFromPrev, s.connectFromPrev])).toEqual([
      [0, 'plane', true],
      [2, 'plane', true],
    ]);
  });

  it('descarta con aviso adjuntos con MIME falso y URLs no http(s)', () => {
    const trip = structuredClone(FIXTURES.multitripV4.trips[0]!) as unknown as {
      tripMeta: { coverImage: string };
      booking: { items: { url: string }[] };
      [k: string]: unknown;
    };
    trip['tripMeta'].coverImage = 'data:image/png;base64,PGh0bWw+PC9odG1sPg=='; // «<html></html>»
    trip['booking'].items[0].url = 'javascript:alert(1)';
    const parsed = parseFile({ trips: [trip] });
    expect(parsed.trips[0]!.tripMeta.coverImage).toBe('');
    expect(parsed.trips[0]!.booking.items[0]!.url).toBe('');
    expect(parsed.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'ATTACHMENT_DROPPED',
          detail: 'tripMeta.coverImage:ATTACHMENT_MIME_MISMATCH',
        }),
        expect.objectContaining({ code: 'URL_DROPPED' }),
      ]),
    );
  });

  it('m1: descarta con aviso las claves __proto__, constructor y prototype sin tocar prototipos', () => {
    // JSON.parse crea `__proto__` como propiedad propia: el caso real de un archivo malicioso.
    const text = raw(FIXTURES.multitripV4)
      .replace(
        '"selectedCountries":{',
        '"selectedCountries":{"__proto__":{"color":"#000","polluted":true},"constructor":{},',
      )
      .replace('"meta":{', '"meta":{"__proto__":{"done":true},"prototype":{"done":true},');
    expect(text).toContain('"__proto__"');
    const result = reader.parseFile(text, NOW);
    if (!result.ok) throw new Error(result.error.code);
    const trip = result.value.trips[0]!;
    expect(Object.getPrototypeOf(trip.selectedCountries)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(trip.agenda.meta)).toBe(Object.prototype);
    expect(Object.keys(trip.selectedCountries)).not.toContain('constructor');
    expect(Object.keys(trip.agenda.meta)).not.toContain('prototype');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    const dropped = result.value.warnings.filter((w) => w.code === 'UNSAFE_KEY_DROPPED');
    expect(dropped.map((w) => w.detail).sort()).toEqual([
      'agenda.meta.__proto__',
      'agenda.meta.prototype',
      'selectedCountries.__proto__',
      'selectedCountries.constructor',
    ]);
  });

  it('avisa de campos desconocidos y monedas no soportadas', () => {
    const trip = structuredClone(FIXTURES.multitripV4.trips[1]!) as unknown as {
      tripMeta: { coverImage: string };
      booking: { items: { url: string }[] };
      [k: string]: unknown;
    };
    trip['campoRaro'] = 1;
    trip['budgetCurrency'] = 'GBP';
    const parsed = parseFile({ trips: [trip] });
    expect(parsed.trips[0]!.budgetCurrency).toBe(parsed.trips[0]!.tripMeta.baseCurrency);
    expect(codes(parsed.warnings)).toEqual(
      expect.arrayContaining(['UNKNOWN_FIELDS_DROPPED', 'VALUE_DEFAULTED']),
    );
  });
});

describe('JsonLegacyFormatReader · localStorage (prioridad de loadAppStore)', () => {
  it('v4 con viajes gana a v3/v2, y avisa de que v3/v2 siguen ahí', () => {
    const parsed = reader.parseStorage(
      storage({
        [LEGACY_KEYS.multitripV4]: FIXTURES.multitripV4,
        [LEGACY_KEYS.savedMapV3]: FIXTURES.savedMapV3,
        [LEGACY_KEYS.profileV1]: FIXTURES.profileV1,
      }),
      NOW,
    )!;
    expect(parsed.format).toBe('multitrip-v4');
    expect(parsed.trips).toHaveLength(2);
    expect(codes(parsed.warnings)).toContain('LEGACY_V3_NOT_READ');
    expect(parsed.profile).toMatchObject({
      legacyId: FIXTURES.profileV1.id,
      name: FIXTURES.profileV1.name,
    });
  });

  it('sin v4, v3 se convierte en un único viaje trip_migrated_1', () => {
    const parsed = reader.parseStorage(
      storage({ [LEGACY_KEYS.savedMapV3]: FIXTURES.savedMapV3 }),
      NOW,
    )!;
    expect(parsed.format).toBe('saved-map-v3');
    expect(parsed.trips.map((t) => t.id)).toEqual([MIGRATED_TRIP_ID]);
    expect(parsed.trips[0]!.tripMeta.title).toBe(FIXTURES.savedMapV3.tripMeta.title);
  });

  it('v2 sin tripMeta recibe un título neutro (no el del preset real, ADR-007)', () => {
    const parsed = reader.parseStorage(
      storage({ [LEGACY_KEYS.savedMapV2]: FIXTURES.savedMapV2 }),
      NOW,
    )!;
    expect(parsed.format).toBe('saved-map-v2');
    expect(parsed.trips[0]!.tripMeta.title).toBe(MIGRATED_TRIP_TITLE);
  });

  it('M2: v4 truncado bloquea y no cae a v3 en silencio; con useOlderFormats lee v3', () => {
    const truncated = raw(FIXTURES.multitripV4).slice(0, 500);
    const values = storage({
      [LEGACY_KEYS.multitripV4]: truncated,
      [LEGACY_KEYS.savedMapV3]: FIXTURES.savedMapV3,
    });
    const blocked = reader.parseStorage(values, NOW)!;
    expect(blocked.blocked).toBe('LEGACY_V4_UNREADABLE');
    expect(blocked.trips).toEqual([]);
    expect(codes(blocked.warnings)).toEqual(['LEGACY_V4_UNREADABLE']);
    const chosen = reader.parseStorage(values, NOW, { useOlderFormats: true })!;
    expect(chosen.blocked).toBeUndefined();
    expect(chosen.format).toBe('saved-map-v3');
    expect(codes(chosen.warnings)).toContain('LEGACY_V4_UNREADABLE');
  });

  it('M2: v4 sin trips[] también es ilegible; v4 con trips: [] es legible (vacío)', () => {
    const noTrips = reader.parseStorage(
      storage({ [LEGACY_KEYS.multitripV4]: { activeTripId: 'x' } }),
      NOW,
    )!;
    expect(noTrips.blocked).toBe('LEGACY_V4_UNREADABLE');
    const empty = reader.parseStorage(
      storage({
        [LEGACY_KEYS.multitripV4]: { activeTripId: null, trips: [] },
        [LEGACY_KEYS.savedMapV2]: FIXTURES.savedMapV2,
      }),
      NOW,
    )!;
    expect(empty.blocked).toBeUndefined();
    expect(empty.format).toBe('saved-map-v2');
  });

  it('v4 vacío y v3 sin paradas ni países: nada que migrar', () => {
    expect(
      reader.parseStorage(
        storage({
          [LEGACY_KEYS.multitripV4]: { activeTripId: null, trips: [] },
          [LEGACY_KEYS.savedMapV3]: { pinnedCities: [], selectedCountries: {} },
          [LEGACY_KEYS.themeV1]: 'daylight',
        }),
        NOW,
      ),
    ).toBeNull();
  });

  it('perfil sin nombre se descarta con aviso; el perfil nunca trae PII (C1)', () => {
    const parsed = reader.parseStorage(
      storage({
        [LEGACY_KEYS.multitripV4]: FIXTURES.multitripV4,
        [LEGACY_KEYS.profileV1]: { id: 'vjr_1', name: '', email: 'x@example.com' },
      }),
      NOW,
    )!;
    expect(parsed.profile).toBeNull();
    expect(codes(parsed.warnings)).toContain('PROFILE_INVALID');
    const ok = reader.parseStorage(
      storage({ [LEGACY_KEYS.profileV1]: { ...FIXTURES.profileV1, email: 'x@example.com' } }),
      NOW,
    )!;
    expect(Object.keys(ok.profile!).sort()).toEqual(
      ['createdAt', 'id', 'legacyId', 'name', 'seenNotifications'].sort(),
    );
  });
});
