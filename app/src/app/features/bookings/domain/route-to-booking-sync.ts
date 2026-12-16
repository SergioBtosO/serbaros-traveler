import type { Currency } from '@/shared/kernel/domain/currency';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { BookingItemId, RouteId, StopId, TripId } from '@/shared/kernel/domain/ids';
import { moneyEquals, type Money } from '@/shared/kernel/domain/money';
import type { Instant } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import { isRecalculable, NO_PAYER, type BookingItem, type BookingSource } from './booking-item';
import {
  chosenPeople,
  legKey,
  lodgingKey,
  presentFor,
  type ChosenPeople,
  type TripPeople,
} from './booking-people';
import type { BookingCategory, BookingSourceKey } from './booking-vocabulary';

/** Parada de la ruta de agenda con la estimación **por persona** de Presupuesto (planning). */
export interface BookingRouteStop {
  readonly id: StopId;
  readonly name: string;
  readonly nights: number;
  readonly transportFromPrev: TransportMode;
  readonly connectedFromPrev: boolean;
  readonly lodgingPerPerson: Money;
  readonly foodPerPerson: Money;
  /** `null` en el destino o con el tramo cortado. */
  readonly legPerPerson: Money | null;
}

/** Ruta de agenda tal como la usa Reservas (C2). */
export interface BookingRoutePlan {
  readonly routeId: RouteId;
  readonly routeName: string;
  readonly currency: Currency;
  readonly stops: readonly BookingRouteStop[];
}

/** Nombre del medio en el título del tramo (legacy `TRANSPORT_MODES[..].label`). */
export const LEG_MODE_LABELS: Readonly<Record<TransportMode, string>> = {
  plane: 'Avión',
  train: 'Tren',
  bus: 'Bus',
  car: 'Automóvil',
  moto: 'Moto',
  walk: 'Caminando',
  ship: 'Barco',
};

export interface SyncInput {
  readonly tripId: TripId;
  readonly plan: BookingRoutePlan;
  readonly people: TripPeople;
  readonly existing: readonly BookingItem[];
  /** `false`: solo el recálculo de D-45 (al abrir Reservas); `true`: también añade (RN-39/40). */
  readonly addMissing: boolean;
  readonly newId: () => BookingItemId;
  readonly at: Instant;
}

export interface SyncResult {
  readonly added: readonly BookingItem[];
  readonly recalculated: readonly BookingItem[];
  readonly removed: readonly BookingItemId[];
}

interface Candidate {
  readonly key: BookingSourceKey;
  readonly category: BookingCategory;
  readonly source: BookingSource;
  readonly perPerson: Money;
  readonly people: ChosenPeople;
  readonly title: string;
  readonly location: string;
  readonly notes: (people: ChosenPeople) => string;
}

const times = (perPerson: Money, count: number): Money => ({
  amountMinor: perPerson.amountMinor * count + 0,
  currency: perPerson.currency,
});

/**
 * Instante de alta de la partida número `index` del lote: `at` + `index` ms, para que el orden de alta
 * (el de la ruta) se conserve al leer, aunque los ids sean aleatorios.
 */
export const batchInstant = (at: Instant, index: number): Instant =>
  index ? (new Date(Date.parse(at) + index).toISOString() as Instant) : at;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const peopleText = (p: ChosenPeople) =>
  p.ids.length ? plural(p.ids.length, 'persona', 'personas') : 'todo el grupo';

/** Alojamiento con noches > 0 y gente presente (RN-42) y tramos conectados con gente en los dos extremos. */
function candidates(plan: BookingRoutePlan, people: TripPeople): Candidate[] {
  const out: Candidate[] = [];
  plan.stops.forEach((stop, index) => {
    const prev = index > 0 ? plan.stops[index - 1] : undefined;
    if (prev && stop.connectedFromPrev && stop.legPerPerson) {
      const key = { kind: 'leg' as const, from: prev.id, to: stop.id };
      const chosen = chosenPeople(presentFor(key, people) ?? [], people);
      if (chosen) {
        out.push({
          key: legKey(prev.id, stop.id),
          category: 'transport',
          source: { kind: 'leg', routeId: plan.routeId, stopRef: stop.id, fromStopRef: prev.id },
          perPerson: stop.legPerPerson,
          people: chosen,
          title: `${LEG_MODE_LABELS[stop.transportFromPrev]}: ${prev.name} → ${stop.name}`,
          location: `${prev.name} → ${stop.name}`,
          notes: (p) => `Generado desde la ruta (${peopleText(p)})`,
        });
      }
    }
    if (stop.nights > 0) {
      const chosen = chosenPeople(
        presentFor({ kind: 'lodging', stop: stop.id }, people) ?? [],
        people,
      );
      if (chosen) {
        const nights = plural(stop.nights, 'noche', 'noches');
        out.push({
          key: lodgingKey(stop.id),
          category: 'lodging',
          source: { kind: 'lodging', routeId: plan.routeId, stopRef: stop.id },
          perPerson: stop.lodgingPerPerson,
          people: chosen,
          title: `Alojamiento en ${stop.name} (${nights})`,
          location: stop.name,
          notes: (p) => `Generado desde la ruta (${nights} · ${peopleText(p)})`,
        });
      }
    }
  });
  return out;
}

const AUTO_LODGING_TITLE = /^Alojamiento en .+ \(\d+ noches?\)$/;
const AUTO_LEG_TITLE = /^(Avión|Tren|Bus|Automóvil|Moto|Caminando|Barco): .+ → .+$/;
const AUTO_NOTES = /^Generado desde la ruta \(.+\)$/;

const isAutoTitle = (item: BookingItem): boolean =>
  item.source?.kind === 'lodging'
    ? AUTO_LODGING_TITLE.test(item.title)
    : item.source?.kind === 'leg'
      ? AUTO_LEG_TITLE.test(item.title)
      : false;

const isAutoNotes = (item: BookingItem): boolean =>
  item.notes === '' || AUTO_NOTES.test(item.notes);

/** Cuántas paradas o tramos de la ruta de agenda aún no tienen partida en Reservas. */
export function countMissingRouteBookings(
  plan: BookingRoutePlan,
  people: TripPeople,
  existing: readonly BookingItem[],
): number {
  const keys = new Set(
    existing.map((i) => i.sourceKey).filter((k): k is BookingSourceKey => k !== null),
  );
  return candidates(plan, people).filter((c) => !keys.has(c.key)).length;
}

/**
 * **RouteToBookingSync** (RN-39/40/42, D-18, D-45). Idempotente por `sourceKey`: solo añade las
 * claves que faltan, recalcula las generadas que siguen `pending` y sin edición manual (coste,
 * reparto y textos generados como noches/medio de transporte/personas) y retira las generadas
 * pendientes sin editar ni recibo que ya no corresponden a ninguna parada o tramo vigente.
 */
export function syncRouteToBookings(input: SyncInput): SyncResult {
  const { plan, people, existing } = input;
  const byKey = new Map<string, BookingItem[]>();
  for (const item of existing) {
    if (!item.sourceKey) continue;
    byKey.set(item.sourceKey, [...(byKey.get(item.sourceKey) ?? []), item]);
  }
  const payer = people.members.find((m) => m.status !== 'inactive');
  const added: BookingItem[] = [];
  const recalculated: BookingItem[] = [];
  const candidateList = candidates(plan, people);
  const activeKeys = new Set(candidateList.map((c) => c.key));

  for (const c of candidateList) {
    const cost = times(c.perPerson, c.people.count);
    const current = byKey.get(c.key);
    if (current) {
      for (const item of current) {
        if (!isRecalculable(item)) continue;
        const nextTitle = isAutoTitle(item) ? c.title : item.title;
        const nextLocation = isAutoTitle(item) ? c.location : item.location;
        const nextNotes = isAutoNotes(item) ? c.notes(c.people) : item.notes;
        const same =
          moneyEquals(item.cost, cost) &&
          item.participants.ids.join() === c.people.ids.join() &&
          item.title === nextTitle &&
          item.location === nextLocation &&
          item.notes === nextNotes;
        if (!same) {
          recalculated.push({
            ...item,
            title: nextTitle,
            location: nextLocation,
            notes: nextNotes,
            cost,
            participants: { mode: 'auto', ids: c.people.ids },
          });
        }
      }
      continue;
    }
    if (!input.addMissing) continue;
    added.push({
      id: input.newId(),
      tripId: input.tripId,
      category: c.category,
      title: c.title,
      status: 'pending',
      cost,
      payer: payer ? { kind: 'member', memberId: payer.id } : NO_PAYER,
      participants: { mode: 'auto', ids: c.people.ids },
      startDate: null,
      endDate: null,
      location: c.location,
      code: '',
      url: null,
      notes: c.notes(c.people),
      sourceKey: c.key,
      source: c.source,
      routeStopRef: c.source.stopRef,
      manuallyEdited: false,
      meta: newMetadata(batchInstant(input.at, added.length)),
    });
  }

  const removed: BookingItemId[] = [];
  for (const item of existing) {
    if (
      isRecalculable(item) &&
      item.sourceKey !== null &&
      !item.receipt &&
      !activeKeys.has(item.sourceKey)
    ) {
      removed.push(item.id);
    }
  }
  return { added, recalculated, removed };
}
