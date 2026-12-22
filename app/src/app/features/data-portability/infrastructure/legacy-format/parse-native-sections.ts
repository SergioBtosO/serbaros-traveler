import type { ImportWarning } from '../../domain/import-plan';
import type {
  NativeAgenda,
  NativeAgendaEntry,
  NativeAgendaMigration,
  NativeBookingGate,
  NativeBookingItem,
  NativeBookings,
  NativeExperience,
  NativeFileRef,
  NativeFinance,
  NativePayment,
  NativeSections,
} from '../../domain/native-sections';
import { isUnsafeKey } from '../../domain/portable-trip';
import { isObject } from './normalize-legacy-trip';

/**
 * Lectura **estructural** de las secciones nativas `v1` de un respaldo v6 (adenda S05 de ADR-005):
 * tipos y forma. La validación de negocio de `data` la hace cada feature (`RestoreTrip*.conform`), y
 * los adjuntos se validan por magic bytes y tamaño al conformar (D-27, D-46). Lo que no tiene la forma
 * esperada se descarta con `INVALID_RECORD_SKIPPED`.
 */
type Raw = Record<string, unknown>;

const str = (v: unknown): v is string => typeof v === 'string';
const strOrNull = (v: unknown): string | null | undefined =>
  v === null || v === undefined ? null : str(v) ? v : undefined;

/** Copia sin claves inseguras (m1). */
function safeData(v: unknown): Readonly<Record<string, unknown>> | null {
  if (!isObject(v)) return null;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !isUnsafeKey(k)));
}

function dates(r: Raw): { createdAt: string; updatedAt: string } | null {
  return str(r['createdAt']) && str(r['updatedAt'])
    ? { createdAt: r['createdAt'], updatedAt: r['updatedAt'] }
    : null;
}

function gateOf(v: unknown): NativeBookingGate | null {
  if (!isObject(v)) return null;
  const d = dates(v);
  const data = safeData(v['data']);
  return d && data ? { ...d, data } : null;
}

function itemOf(v: unknown): NativeBookingItem | null {
  if (!isObject(v) || !str(v['id'])) return null;
  const d = dates(v);
  const data = safeData(v['data']);
  const sourceKey = strOrNull(v['sourceKey']);
  const legacyId = strOrNull(v['legacyId']);
  const receipt = photoOf(v['receipt']);
  if (!d || !data || sourceKey === undefined || legacyId === undefined || receipt === undefined) {
    return null;
  }
  return {
    id: v['id'],
    sourceKey,
    legacyId,
    code: str(v['code']) ? v['code'] : '',
    ...(receipt ? { receipt } : {}),
    ...(str(v['receiptData']) ? { receiptData: v['receiptData'] } : {}),
    ...d,
    data,
  };
}

function entryOf(v: unknown): NativeAgendaEntry | null {
  if (!isObject(v) || !str(v['id']) || !str(v['date'])) return null;
  const d = dates(v);
  const data = safeData(v['data']);
  const legacyId = strOrNull(v['legacyId']);
  if (!d || !data || legacyId === undefined) return null;
  return { id: v['id'], date: v['date'], legacyId, ...d, data };
}

function photoOf(v: unknown): NativeFileRef | null | undefined {
  if (v === null || v === undefined) return null;
  if (!isObject(v) || !str(v['fileId']) || !str(v['mimeType'])) return undefined;
  const size = v['sizeBytes'];
  if (typeof size !== 'number') return undefined;
  return { fileId: v['fileId'], mimeType: v['mimeType'], sizeBytes: size };
}

function experienceOf(v: unknown): NativeExperience | null {
  if (!isObject(v) || !str(v['itemKey'])) return null;
  const d = dates(v);
  const data = safeData(v['data']);
  const photo = photoOf(v['photo']);
  if (!d || !data || photo === undefined) return null;
  return {
    itemKey: v['itemKey'],
    photo,
    ...(str(v['photoData']) ? { photoData: v['photoData'] } : {}),
    ...d,
    data,
  };
}

function paymentOf(v: unknown): NativePayment | null {
  if (!isObject(v) || !str(v['id'])) return null;
  const d = dates(v);
  const data = safeData(v['data']);
  const legacyId = strOrNull(v['legacyId']);
  const receipt = photoOf(v['receipt']);
  if (!d || !data || legacyId === undefined || receipt === undefined) return null;
  return {
    id: v['id'],
    legacyId,
    receipt,
    ...(str(v['receiptData']) ? { receiptData: v['receiptData'] } : {}),
    ...d,
    data,
  };
}

function migrationOf(v: unknown): NativeAgendaMigration | null | undefined {
  if (v === null || v === undefined) return null;
  if (!isObject(v) || !str(v['id']) || !str(v['appliedAt']) || !str(v['checksum'])) {
    return undefined;
  }
  const counts: Record<string, number> = {};
  for (const [k, n] of Object.entries(isObject(v['counts']) ? v['counts'] : {})) {
    if (!isUnsafeKey(k) && typeof n === 'number') counts[k] = n;
  }
  const idMap: Record<string, string> = {};
  for (const [k, id] of Object.entries(isObject(v['idMap']) ? v['idMap'] : {})) {
    if (!isUnsafeKey(k) && str(id)) idMap[k] = id;
  }
  return { id: v['id'], appliedAt: v['appliedAt'], checksum: v['checksum'], counts, idMap };
}

function list<T>(v: unknown, read: (x: unknown) => T | null, skip: () => void): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const x of v) {
    const r = read(x);
    if (r) out.push(r);
    else skip();
  }
  return out;
}

export function parseNativeSections(
  raw: unknown,
  tripId: string,
  warnings: ImportWarning[],
): NativeSections | undefined {
  if (!isObject(raw)) return undefined;
  let skipped = 0;
  const skip = () => {
    skipped += 1;
  };
  let bookings: NativeBookings | null = null;
  const b = raw['bookings'];
  if (isObject(b) && typeof b['schema'] === 'number') {
    const gate = b['gate'] === null || b['gate'] === undefined ? null : gateOf(b['gate']);
    if (b['gate'] && !gate) skip();
    bookings = { schema: b['schema'], gate, items: list(b['items'], itemOf, skip) };
  } else if (b !== null && b !== undefined) skip();
  let agenda: NativeAgenda | null = null;
  const a = raw['agenda'];
  if (isObject(a) && typeof a['schema'] === 'number') {
    const legacyImport = migrationOf(a['legacyImport']);
    if (legacyImport === undefined) skip();
    agenda = {
      schema: a['schema'],
      entries: list(a['entries'], entryOf, skip),
      experiences: list(a['experiences'], experienceOf, skip),
      legacyImport: legacyImport ?? null,
    };
  } else if (a !== null && a !== undefined) skip();
  let finance: NativeFinance | null = null;
  const f = raw['finance'];
  if (isObject(f) && typeof f['schema'] === 'number') {
    const exchangeRates =
      f['exchangeRates'] === null || f['exchangeRates'] === undefined
        ? null
        : gateOf(f['exchangeRates']);
    if (f['exchangeRates'] && !exchangeRates) skip();
    const commonFund =
      f['commonFund'] === null || f['commonFund'] === undefined ? null : gateOf(f['commonFund']);
    if (f['commonFund'] && !commonFund) skip();
    const paymentsMigration = migrationOf(f['paymentsMigration']);
    if (paymentsMigration === undefined) skip();
    finance = {
      schema: f['schema'],
      payments: list(f['payments'], paymentOf, skip),
      exchangeRates,
      commonFund,
      paymentsMigration: paymentsMigration ?? null,
    };
  } else if (f !== null && f !== undefined) skip();
  // Portada de V1 (M2): la referencia y, con «incluir adjuntos», la imagen. Se valida al conformar.
  const cover = photoOf(raw['cover']);
  if (cover === undefined) skip();
  const coverData = str(raw['coverData']) ? raw['coverData'] : undefined;
  if (skipped > 0) {
    warnings.push({ code: 'INVALID_RECORD_SKIPPED', tripId, detail: `v1:${skipped}` });
  }
  if (!bookings && !agenda && !finance && !cover && coverData === undefined) return undefined;
  return {
    bookings,
    agenda,
    ...(finance ? { finance } : {}),
    ...(cover ? { cover } : {}),
    ...(coverData !== undefined ? { coverData } : {}),
  };
}
