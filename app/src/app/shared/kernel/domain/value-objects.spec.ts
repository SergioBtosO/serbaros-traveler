import { parseCurrency, isCurrency } from './currency';
import { dateRange, rangeLengthInDays, tripTimeStatus, UNDEFINED_DATES } from './date-range';
import { isValidMetadata, newMetadata, touch } from './entity-metadata';
import { fileRef } from './file-ref';
import { geoPoint, haversineKm } from './geo-point';
import { parseId } from './id';
import { parseLegacyId, type FileId, type TripId } from './ids';
import {
  addMoney,
  compareMoney,
  money,
  moneyFromDecimal,
  roundHalfEven,
  subtractMoney,
  toDecimal,
  zeroMoney,
} from './money';
import { cleanText, normalizeForComparison } from './text';
import { parseLocalDate, type Instant, type LocalDate } from './time';
import { isTransportMode } from './transport-mode';

const d = (value: string): LocalDate => parseLocalDate(value)!;
const at = (value: string): Instant => value as Instant;

describe('IDs (TVA-006)', () => {
  it('parseId acepta UUID y lo normaliza a minúsculas', () => {
    const id = parseId<'Trip'>('00000000-0000-4000-8000-00000000000A');
    expect(id).toBe('00000000-0000-4000-8000-00000000000a');
    const typed: TripId | null = id;
    expect(typed).not.toBeNull();
  });

  it('parseId rechaza los ids legacy, que se guardan aparte como LegacyId', () => {
    expect(parseId('trip_1801000000000_qa7x')).toBeNull();
    expect(parseId('route_1')).toBeNull();
    expect(parseLegacyId(' trip_1801000000000_qa7x ')).toBe('trip_1801000000000_qa7x');
    expect(parseLegacyId('  ')).toBeNull();
  });
});

describe('EntityMetadata (TVA-006)', () => {
  it('nace en la versión 1 y cada escritura sube la versión y updatedAt', () => {
    const created = newMetadata(at('2026-11-25T10:00:00.000Z'));
    expect(created).toEqual({
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-25T10:00:00.000Z',
      version: 1,
    });
    const written = touch(
      touch(created, at('2026-11-25T11:00:00.000Z')),
      at('2026-11-26T09:00:00.000Z'),
    );
    expect(written).toEqual({
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-26T09:00:00.000Z',
      version: 3,
    });
    expect(isValidMetadata(written)).toBe(true);
  });

  it('detecta metadatos rehidratados no válidos', () => {
    const base = newMetadata(at('2026-11-25T10:00:00.000Z'));
    expect(isValidMetadata({ ...base, version: 0 })).toBe(false);
    expect(isValidMetadata({ ...base, version: 1.5 })).toBe(false);
    expect(isValidMetadata({ ...base, updatedAt: at('2026-11-24T10:00:00.000Z') })).toBe(false);
  });
});

describe('Currency (RN-04, ADR-024)', () => {
  it('admite las 12 monedas del catálogo sin distinguir mayúsculas y rechaza desconocidas', () => {
    expect(parseCurrency('eur')).toBe('EUR');
    expect(parseCurrency(' COP ')).toBe('COP');
    expect(parseCurrency('jpy')).toBe('JPY');
    expect(parseCurrency('gbp')).toBe('GBP');
    expect(parseCurrency('XYZ')).toBeNull();
    expect(isCurrency('USD')).toBe(true);
    expect(isCurrency('MXN')).toBe(true);
    expect(isCurrency(42)).toBe(false);
  });
});

describe('Money (D-13, ADR-018)', () => {
  it('solo admite enteros en unidades menores', () => {
    expect(money(250000, 'EUR')).toEqual({
      ok: true,
      value: { amountMinor: 250000, currency: 'EUR' },
    });
    const bad = money(10.5, 'EUR');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('MONEY_NOT_INTEGER');
  });

  it('convierte los importes decimales del legacy con half-even a céntimos', () => {
    // Fixture v4, viaje A: estimatedBudget 2500 EUR y customLodgingCostEur 95.
    expect(moneyFromDecimal(2500, 'EUR')).toEqual({
      ok: true,
      value: { amountMinor: 250000, currency: 'EUR' },
    });
    expect(moneyFromDecimal(95, 'EUR')).toEqual({
      ok: true,
      value: { amountMinor: 9500, currency: 'EUR' },
    });
    // Los importes COP grandes también llevan escala 2 y siguen siendo enteros seguros.
    expect(moneyFromDecimal(11625000, 'COP')).toEqual({
      ok: true,
      value: { amountMinor: 1162500000, currency: 'COP' },
    });
    // 12,345 × 100 = 1234,4999… en binario: es un empate y va al par.
    const usd = moneyFromDecimal(12.345, 'USD');
    expect(usd.ok && usd.value.amountMinor).toBe(1234);
    expect(usd.ok && toDecimal(usd.value)).toBe(12.34);
    expect(moneyFromDecimal(Number.NaN, 'EUR').ok).toBe(false);
  });

  it('roundHalfEven redondea los empates al par', () => {
    expect(roundHalfEven(0.5)).toBe(0);
    expect(roundHalfEven(1.5)).toBe(2);
    expect(roundHalfEven(2.5)).toBe(2);
    expect(roundHalfEven(100.49999999999999)).toBe(100);
    expect(roundHalfEven(2.51)).toBe(3);
    expect(roundHalfEven(-2.5)).toBe(-2);
  });

  it('suma, resta y compara solo en la misma moneda', () => {
    const a = { amountMinor: 1000, currency: 'EUR' } as const;
    const b = { amountMinor: 250, currency: 'EUR' } as const;
    expect(addMoney(a, b)).toEqual({ ok: true, value: { amountMinor: 1250, currency: 'EUR' } });
    expect(subtractMoney(b, a)).toEqual({
      ok: true,
      value: { amountMinor: -750, currency: 'EUR' },
    });
    expect(compareMoney(a, b)).toEqual({ ok: true, value: 1 });
    const mixed = addMoney(a, zeroMoney('COP'));
    expect(mixed.ok).toBe(false);
    if (!mixed.ok) expect(mixed.error.code).toBe('MONEY_CURRENCY_MISMATCH');
  });
});

describe('DateRange (RN-02, RN-08)', () => {
  it('admite extremos vacíos mientras sean «Fechas por definir»', () => {
    expect(dateRange(null, null)).toEqual({ ok: true, value: UNDEFINED_DATES });
    // Fixture fechas-sin-regreso: startDate sin endDate.
    expect(dateRange(d('2027-03-01'), null).ok).toBe(true);
    expect(dateRange(null, d('2027-03-01')).ok).toBe(true);
  });

  it('rechaza un regreso anterior al inicio y acepta el mismo día', () => {
    const bad = dateRange(d('2027-05-24'), d('2027-05-10'));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('DATE_RANGE_END_BEFORE_START');
    expect(dateRange(d('2027-05-10'), d('2027-05-10')).ok).toBe(true);
  });

  it('calcula la duración solo si están los dos extremos', () => {
    expect(rangeLengthInDays({ start: d('2027-05-10'), end: d('2027-05-24') })).toBe(14);
    expect(rangeLengthInDays({ start: d('2027-05-10'), end: null })).toBeNull();
  });

  it('estado temporal como el legacy (RN-08)', () => {
    const range = { start: d('2027-05-10'), end: d('2027-05-24') };
    expect(tripTimeStatus(UNDEFINED_DATES, d('2027-01-01'))).toEqual({ kind: 'undefined' });
    expect(tripTimeStatus(range, d('2027-05-01'))).toEqual({ kind: 'upcoming', daysLeft: 9 });
    expect(tripTimeStatus(range, d('2027-05-10'))).toEqual({ kind: 'ongoing' });
    expect(tripTimeStatus(range, d('2027-05-24'))).toEqual({ kind: 'ongoing' });
    expect(tripTimeStatus(range, d('2027-05-25'))).toEqual({ kind: 'finished' });
    // Sin regreso: el viaje dura el día de inicio.
    const open = { start: d('2027-03-01'), end: null };
    expect(tripTimeStatus(open, d('2027-03-01'))).toEqual({ kind: 'ongoing' });
    expect(tripTimeStatus(open, d('2027-03-02'))).toEqual({ kind: 'finished' });
  });
});

describe('GeoPoint', () => {
  it('valida los rangos de latitud y longitud', () => {
    expect(geoPoint(41.9028, 12.4964).ok).toBe(true);
    expect(geoPoint(-90, 180).ok).toBe(true);
    const lat = geoPoint(90.1, 0);
    expect(!lat.ok && lat.error.code).toBe('GEO_LAT_OUT_OF_RANGE');
    const lon = geoPoint(0, -180.5);
    expect(!lon.ok && lon.error.code).toBe('GEO_LON_OUT_OF_RANGE');
    expect(geoPoint(Number.NaN, 0).ok).toBe(false);
  });

  it('Haversine con el radio del legacy (Roma–Florencia ≈ 231 km, Roma–Ciudad de México ≈ 10 240 km)', () => {
    const roma = { lat: 41.9028, lon: 12.4964 };
    const florencia = { lat: 43.7696, lon: 11.2558 };
    const cdmx = { lat: 19.4326, lon: -99.1332 };
    expect(haversineKm(roma, roma)).toBe(0);
    expect(haversineKm(roma, florencia)).toBeCloseTo(231.2, 0);
    expect(haversineKm(roma, cdmx)).toBeGreaterThan(10_200);
    expect(haversineKm(roma, cdmx)).toBeLessThan(10_300);
  });
});

describe('Texto, transporte y FileRef', () => {
  it('normaliza para comparar sin tildes, mayúsculas ni espacios sobrantes', () => {
    expect(normalizeForComparison('  Ciudad de  MÉXICO ')).toBe('ciudad de mexico');
    expect(normalizeForComparison('Nápoles')).toBe(normalizeForComparison('napoles'));
    expect(cleanText('  Ruta   2 ')).toBe('Ruta 2');
  });

  it('reconoce los 7 medios de transporte del legacy', () => {
    expect(['plane', 'train', 'bus', 'car', 'moto', 'walk', 'ship'].every(isTransportMode)).toBe(
      true,
    );
    expect(isTransportMode('rocket')).toBe(false);
  });

  it('FileRef solo admite los MIME de ADR-017 y tamaños enteros', () => {
    const id = '00000000-0000-4000-8000-000000000001' as FileId;
    expect(fileRef(id, 'image/jpeg', 120_000).ok).toBe(true);
    const mime = fileRef(id, 'text/html', 10);
    expect(!mime.ok && mime.error.code).toBe('FILE_MIME_NOT_ALLOWED');
    const size = fileRef(id, 'image/png', -1);
    expect(!size.ok && size.error.code).toBe('FILE_SIZE_INVALID');
  });
});
