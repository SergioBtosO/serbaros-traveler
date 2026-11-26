import {
  FUND_PAYER,
  isUnsafeKey,
  LIVES_AT_DESTINATION,
  type PortableExperience,
  type PortableStop,
  type PortableTrip,
} from './portable-trip';
import { traceId, type ImportWarning } from './import-plan';

/**
 * Remapeo de identificadores de un viaje a UUID (ADR-019, D-24, O1 de la segunda opinión de S02).
 *
 * Funciona en dos pasos para que el dominio siga siendo puro y síncrono:
 * 1. `collectIdKeys` enumera **claves con ámbito** de todos los ids del viaje (y de los ids huérfanos
 *    que se referencian sin existir), p. ej. `trv:trv_1_me` o `stop:<rutaId>:<paradaId>`.
 * 2. La aplicación asigna un UUID a cada clave (determinista con `Hasher` en la migración, o nuevo
 *    con `IdGenerator` al importar como copia) y `remapTrip` reescribe ids y referencias.
 *
 * Las paradas llevan la ruta en su clave: en el legacy la copia de una ruta comparte los ids de
 * parada con su original (l. 13413), y en V1 cada parada de cada ruta tiene id propio (ADR-013 §4).
 * Las referencias a paradas (`routeStopId`, `sourceId`, claves de `agenda.meta`) se resuelven contra
 * la **ruta de agenda**, que es la que gobierna Reservas y Agenda (C2).
 */

export type IdKey = string;

export const tripKey = (): IdKey => 'trip';
const routeKey = (id: string) => `route:${id}`;
const stopKey = (routeId: string, stopId: string) => `stop:${routeId}:${stopId}`;
const k = (scope: string, id: string) => `${scope}:${id}`;

/** Prefijos de las claves de `agenda.meta` (l. 12390, 12417, 12436, 12453). */
const META_LEG = 'leg_';
const META_HOTEL = 'hotel_';
const META_BOOKING = 'bk_';
const META_ENTRY = 'ent_';

export function collectIdKeys(trip: PortableTrip): IdKey[] {
  const keys = new Set<IdKey>([tripKey()]);
  for (const route of trip.routes) {
    keys.add(routeKey(route.id));
    for (const stop of route.pinnedCities) keys.add(stopKey(route.id, stop.id));
  }
  const meta = trip.tripMeta;
  for (const t of meta.travelers) keys.add(k('trv', t.id));
  for (const o of meta.origins) keys.add(k('org', o.id));
  const b = trip.booking;
  for (const i of b.items) keys.add(k('bki', i.id));
  for (const p of b.payments) keys.add(k('pay', p.id));
  for (const c of b.fund.contributions) keys.add(k('fc', c.id));
  for (const g of b.subgroups) keys.add(k('sg', g.id));
  for (const c of b.checklist) keys.add(k('chk', c.id));
  for (const e of trip.agenda.entries) keys.add(k('ag', e.id));
  for (const h of trip.history) keys.add(k('hist', h.id));
  // Integrantes referenciados que ya no existen (RN-20): se conservan como referencia con UUID propio.
  for (const id of memberReferences(trip)) keys.add(k('trv', id));
  return [...keys];
}

function memberReferences(trip: PortableTrip): string[] {
  const b = trip.booking;
  return [
    ...b.items.flatMap((i) => [i.payerId, ...i.participantIds]),
    ...b.payments.flatMap((p) => [p.fromId, p.toId]),
    ...b.fund.contributions.map((c) => c.memberId),
    ...b.subgroups.flatMap((g) => g.memberIds),
  ].filter((id) => id !== '' && id !== FUND_PAYER);
}

export interface RemapResult {
  readonly trip: PortableTrip;
  /** `id nuevo → id legacy` de todo lo remapeado (para `legacy.idMap` y `MigrationRecord.idMap`). */
  readonly idMap: Readonly<Record<string, string>>;
  readonly warnings: readonly ImportWarning[];
}

/**
 * Reescribe todos los ids del viaje con `ids` (clave con ámbito → UUID). `viajeroIds` traduce los
 * `viajeroId` (`vjr_…`) al UUID del perfil (D-24); los que no traduce se dejan vacíos con aviso.
 */
export function remapTrip(
  trip: PortableTrip,
  ids: ReadonlyMap<IdKey, string>,
  viajeroIds: (legacyViajeroId: string) => string | null,
): RemapResult {
  const warnings: ImportWarning[] = [];
  const idMap: Record<string, string> = {};
  const sourceTripId = trip.id;
  const id = (key: IdKey, original: string): string => {
    const next = ids.get(key);
    if (!next) throw new Error(`Falta el id para la clave ${key}`);
    idMap[next] = original;
    return next;
  };
  const orphan = (what: string) =>
    warnings.push({ code: 'ORPHAN_REFERENCE', tripId: sourceTripId, detail: what });

  const agenda = trip.routes.find((r) => r.id === trip.agendaRouteId) ?? trip.routes[0];
  const stopIn = (routeId: string, stopId: string) => ids.get(stopKey(routeId, stopId));
  /** Parada referenciada desde Reservas/Agenda: primero la ruta de agenda, luego cualquier otra. */
  const refStop = (stopId: string): string | null => {
    if (agenda && agenda.pinnedCities.some((s) => s.id === stopId))
      return stopIn(agenda.id, stopId)!;
    const other = trip.routes.find((r) => r.pinnedCities.some((s) => s.id === stopId));
    return other ? stopIn(other.id, stopId)! : null;
  };
  const member = (ref: string, where: string): string => {
    if (ref === '' || ref === FUND_PAYER) return ref;
    if (!trip.tripMeta.travelers.some((t) => t.id === ref)) orphan(`${where}:${ref}`);
    return ids.get(k('trv', ref))!;
  };
  const origins = new Set(trip.tripMeta.origins.map((o) => o.id));

  const routes = trip.routes.map((route) => ({
    ...route,
    id: id(routeKey(route.id), route.id),
    pinnedCities: route.pinnedCities.map((stop): PortableStop => ({
      ...stop,
      id: id(stopKey(route.id, stop.id), stop.id),
    })),
  }));

  const travelers = trip.tripMeta.travelers.map((t) => {
    let livesIn = t.livesIn;
    if (livesIn !== '' && livesIn !== LIVES_AT_DESTINATION) {
      if (origins.has(livesIn)) livesIn = ids.get(k('org', livesIn))!;
      else orphan(`livesIn:${livesIn}`);
    }
    let viajeroId = t.viajeroId;
    if (viajeroId !== '') {
      const mapped = viajeroIds(viajeroId);
      if (mapped) idMap[mapped] = viajeroId;
      else orphan(`viajeroId:${viajeroId}`);
      viajeroId = mapped ?? '';
    }
    return { ...t, id: id(k('trv', t.id), t.id), livesIn, viajeroId };
  });
  // Los huérfanos también quedan en el mapa, para poder volver al id legacy en el round-trip.
  for (const ref of memberReferences(trip)) {
    const next = ids.get(k('trv', ref));
    if (next) idMap[next] = ref;
  }

  const remapSourceId = (sourceId: string | undefined): string | undefined => {
    if (sourceId === undefined) return undefined;
    if (sourceId.startsWith('lodging_')) {
      const stop = refStop(sourceId.slice('lodging_'.length));
      if (stop) return `lodging_${stop}`;
    } else if (sourceId.startsWith('transport_')) {
      const pair = splitStopPair(sourceId.slice('transport_'.length), trip);
      if (pair) {
        const a = refStop(pair[0]);
        const b = refStop(pair[1]);
        if (a && b) return `transport_${a}_${b}`;
      }
    } else if (sourceId.startsWith('ownleg_')) {
      return sourceId; // Lleva slugs de nombres, no ids (l. 13788–13791).
    }
    orphan(`sourceId:${sourceId}`);
    return sourceId;
  };

  const items = trip.booking.items.map((item) => {
    let routeStopId = item.routeStopId;
    if (routeStopId !== undefined && routeStopId !== '') {
      const mapped = refStop(routeStopId);
      if (mapped) routeStopId = mapped;
      else orphan(`routeStopId:${routeStopId}`);
    }
    return {
      ...item,
      id: id(k('bki', item.id), item.id),
      ...(item.sourceId !== undefined ? { sourceId: remapSourceId(item.sourceId) } : {}),
      ...(item.routeStopId !== undefined ? { routeStopId } : {}),
      payerId: member(item.payerId, 'payerId'),
      participantIds: item.participantIds.map((p) => member(p, 'participantIds')),
    };
  });

  const entryIds = new Set(trip.agenda.entries.map((e) => e.id));
  const itemIds = new Set(trip.booking.items.map((i) => i.id));
  const meta: Record<string, PortableExperience> = {};
  for (const [key, value] of Object.entries(trip.agenda.meta)) {
    const next = remapMetaKey(key, {
      stop: refStop,
      item: (x) => (itemIds.has(x) ? ids.get(k('bki', x))! : null),
      entry: (x) => (entryIds.has(x) ? ids.get(k('ag', x))! : null),
    });
    const target = next ?? key;
    if (isUnsafeKey(target)) {
      warnings.push({
        code: 'UNSAFE_KEY_DROPPED',
        tripId: sourceTripId,
        detail: `agenda.meta.${key}`,
      });
      continue;
    }
    if (next === null) orphan(`agenda.meta:${key}`);
    meta[target] = value;
  }

  const next: PortableTrip = {
    ...trip,
    id: id(tripKey(), trip.id),
    tripMeta: {
      ...trip.tripMeta,
      travelers,
      origins: trip.tripMeta.origins.map((o) => ({ ...o, id: id(k('org', o.id), o.id) })),
    },
    routes,
    agendaRouteId: ids.get(routeKey(trip.agendaRouteId)) ?? routes[0]!.id,
    activeRouteId: ids.get(routeKey(trip.activeRouteId)) ?? routes[0]!.id,
    booking: {
      ...trip.booking,
      items,
      payments: trip.booking.payments.map((p) => ({
        ...p,
        id: id(k('pay', p.id), p.id),
        fromId: member(p.fromId, 'fromId'),
        toId: member(p.toId, 'toId'),
      })),
      fund: {
        ...trip.booking.fund,
        contributions: trip.booking.fund.contributions.map((c) => ({
          ...c,
          id: id(k('fc', c.id), c.id),
          memberId: member(c.memberId, 'memberId'),
        })),
      },
      subgroups: trip.booking.subgroups.map((g) => ({
        ...g,
        id: id(k('sg', g.id), g.id),
        memberIds: g.memberIds.map((m) => member(m, 'subgroup')),
      })),
      checklist: trip.booking.checklist.map((c) => ({ ...c, id: id(k('chk', c.id), c.id) })),
    },
    agenda: {
      entries: trip.agenda.entries.map((e) => ({ ...e, id: id(k('ag', e.id), e.id) })),
      meta,
    },
    history: trip.history.map((h) => ({ ...h, id: id(k('hist', h.id), h.id) })),
  };
  // Un id generado por el ACL (`*_missing_*`) no identifica nada: el viaje queda sin traza.
  const legacyTripId = traceId(trip) ?? '';
  // Si el viaje ya traía traza (respaldo v5), se compone: id nuevo → id legacy original.
  const prior = trip.legacy?.idMap ?? {};
  const composed: Record<string, string> = {};
  for (const [nid, oid] of Object.entries(idMap)) composed[nid] = prior[oid] ?? oid;
  delete composed[next.id];
  return {
    trip: { ...next, legacy: { id: legacyTripId, idMap: composed } },
    idMap,
    warnings: dedupe(warnings),
  };
}

/** `transport_<a>_<b>`: los ids de parada llevan `_`, así que se busca el corte que da dos paradas. */
function splitStopPair(rest: string, trip: PortableTrip): [string, string] | null {
  const all = new Set(trip.routes.flatMap((r) => r.pinnedCities.map((s) => s.id)));
  for (let i = rest.indexOf('_'); i > 0; i = rest.indexOf('_', i + 1)) {
    const a = rest.slice(0, i);
    const b = rest.slice(i + 1);
    if (all.has(a) && all.has(b)) return [a, b];
  }
  return null;
}

interface MetaResolvers {
  stop(id: string): string | null;
  item(id: string): string | null;
  entry(id: string): string | null;
}

/** Reescribe una clave de `agenda.meta` con ids nuevos; `null` si apunta a algo que no existe. */
export function remapMetaKey(key: string, r: MetaResolvers): string | null {
  if (key.startsWith(META_LEG)) {
    const s = r.stop(key.slice(META_LEG.length));
    return s ? `${META_LEG}${s}` : null;
  }
  if (key.startsWith(META_HOTEL)) {
    const rest = key.slice(META_HOTEL.length);
    const cut = rest.lastIndexOf('_');
    if (cut <= 0) return null;
    const s = r.stop(rest.slice(0, cut));
    return s ? `${META_HOTEL}${s}${rest.slice(cut)}` : null;
  }
  if (key.startsWith(META_BOOKING)) {
    const i = r.item(key.slice(META_BOOKING.length));
    return i ? `${META_BOOKING}${i}` : null;
  }
  if (key.startsWith(META_ENTRY)) {
    const e = r.entry(key.slice(META_ENTRY.length));
    return e ? `${META_ENTRY}${e}` : null;
  }
  return null;
}

function dedupe(warnings: ImportWarning[]): ImportWarning[] {
  const seen = new Set<string>();
  return warnings.filter((w) => {
    const key = `${w.code}|${w.tripId}|${w.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * UUID v8 (RFC 9562, «custom») a partir de un digest hexadecimal (SHA-256): el remapeo
 * determinista de D-24. `isUuid` del kernel acepta las versiones 1–8.
 */
export function uuidFromDigest(hex: string): string {
  if (!/^[0-9a-f]{32,}$/i.test(hex)) throw new Error('Digest no válido');
  const h = hex.toLowerCase().slice(0, 32).split('');
  h[12] = '8';
  h[16] = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}
