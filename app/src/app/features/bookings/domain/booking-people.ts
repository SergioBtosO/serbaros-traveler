import { isUuid } from '@/shared/kernel/domain/id';
import type { MemberId, StopId } from '@/shared/kernel/domain/ids';
import type { BookingItem } from './booking-item';
import { isActualExpense } from './booking-progress';
import type { BookingSourceKey } from './booking-vocabulary';

/** Lo que bookings necesita de un integrante (lo da trips por su public-api). */
export interface BookingMember {
  readonly id: MemberId;
  readonly status: 'confirmed' | 'pending' | 'inactive';
}

/**
 * Personas del viaje para Reservas: integrantes, mínimo del viaje y quién está en cada parada de la
 * ruta de agenda (legacy `getRoutePresence`; las bajas ya vienen fuera).
 */
export interface TripPeople {
  readonly members: readonly BookingMember[];
  readonly membersMin: number;
  readonly presence: ReadonlyMap<StopId, readonly MemberId[]>;
}

/** Personas con las que se calcula y se reparte una partida generada (D-18). */
export interface ChosenPeople {
  readonly count: number;
  readonly ids: readonly MemberId[];
}

const assignable = (people: TripPeople): readonly BookingMember[] =>
  people.members.filter((m) => m.status !== 'inactive');

/**
 * **D-18** (la regla única de D-01 aplicada a los presentes): confirmados presentes → registrados
 * presentes. Si el viaje no tiene integrantes, el mínimo del viaje y nadie en el reparto. Si tiene
 * integrantes pero no hay nadie presente, `null` (no se genera, RN-42).
 */
export function chosenPeople(
  present: readonly MemberId[],
  people: TripPeople,
): ChosenPeople | null {
  const active = assignable(people);
  if (!active.length) return { count: Math.max(1, people.membersMin), ids: [] };
  const here = active.filter((m) => present.includes(m.id));
  if (!here.length) return null;
  const confirmed = here.filter((m) => m.status === 'confirmed');
  const chosen = confirmed.length ? confirmed : here;
  return { count: chosen.length, ids: chosen.map((m) => m.id) };
}

/** Clave de generación interpretada (formatos del legacy, con ids V1). */
export type ParsedSourceKey =
  | { readonly kind: 'lodging'; readonly stop: StopId }
  | { readonly kind: 'activity'; readonly stop: StopId }
  | { readonly kind: 'leg'; readonly from: StopId; readonly to: StopId };

export const lodgingKey = (stop: StopId): BookingSourceKey => `lodging_${stop}` as BookingSourceKey;
export const activityKey = (stop: StopId): BookingSourceKey =>
  `activity_${stop}` as BookingSourceKey;
export const legKey = (from: StopId, to: StopId): BookingSourceKey =>
  `transport_${from}_${to}` as BookingSourceKey;

/** `lodging_<id>`, `activity_<id>` o `transport_<id>_<id>` con UUID; el resto (`ownleg_…`), `null`. */
export function parseSourceKey(key: string | null): ParsedSourceKey | null {
  if (!key) return null;
  const [kind, ...rest] = key.split('_');
  if ((kind === 'lodging' || kind === 'activity') && rest.length === 1 && isUuid(rest[0]!)) {
    return { kind, stop: rest[0] as StopId };
  }
  if (kind === 'transport' && rest.length === 2 && rest.every(isUuid)) {
    return { kind: 'leg', from: rest[0] as StopId, to: rest[1] as StopId };
  }
  return null;
}

/** Presentes en una parada (`atStop`) o en un tramo (`onLeg`: en la anterior **y** en la actual). */
export function presentFor(key: ParsedSourceKey, people: TripPeople): readonly MemberId[] | null {
  const at = (stop: StopId) => people.presence.get(stop);
  if (key.kind !== 'leg') return at(key.stop) ?? null;
  const from = at(key.from);
  const to = at(key.to);
  return from && to ? from.filter((id) => to.includes(id)) : null;
}

/**
 * **ParticipantResolver** (01 §5, D-16): manual > historial > presencia > guardados > todos. Un gasto
 * real ya está repartido: se respeta lo guardado (o todos los registrados), bajas incluidas. En los
 * pasos automáticos de lo previsto no entran los integrantes de baja; el reparto manual se respeta.
 * La presencia aplica a las partidas de alojamiento y transporte ligadas a la ruta, con D-18.
 */
export function resolveParticipants(item: BookingItem, people: TripPeople): readonly MemberId[] {
  const known = new Set(people.members.map((m) => m.id));
  const active = assignable(people).map((m) => m.id);
  const { mode, ids } = item.participants;
  const stored = ids.filter((id) => known.has(id));
  if (mode === 'manual' && stored.length) return stored;
  if (isActualExpense(item)) return stored.length ? stored : [...known];
  if (mode === 'auto') {
    const key = parseSourceKey(item.sourceKey);
    const present = key && key.kind !== 'activity' ? presentFor(key, people) : null;
    if (present) {
      const chosen = chosenPeople(present, people);
      if (chosen?.ids.length) return chosen.ids;
    }
  }
  const saved = stored.filter((id) => active.includes(id));
  return saved.length ? saved : active;
}

/**
 * Fija el reparto automático cuando una partida **pasa** a ser gasto real, con la regla de lo previsto
 * (presencia, sin bajas). Desde ahí `resolveParticipants` ya no lo mueve. Sin cambios si ya era real.
 */
export function freezeParticipants(
  next: BookingItem,
  previous: BookingItem | null,
  people: TripPeople,
): BookingItem {
  if (!isActualExpense(next) || (previous && isActualExpense(previous))) return next;
  if (next.participants.mode !== 'auto') return next;
  const ids = resolveParticipants({ ...next, status: 'pending' }, people);
  return { ...next, participants: { mode: 'auto', ids } };
}
