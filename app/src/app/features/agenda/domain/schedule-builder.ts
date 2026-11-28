import type { BookingItemId, AgendaEntryId, RouteId, StopId } from '@/shared/kernel/domain/ids';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import { daysBetween, type LocalDate } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { AgendaEntry, AgendaEntryType, LocalTime } from './agenda-entry';
import { addDays } from './local-date';
import type { ScheduleItemKey } from './schedule-item-key';

/** Parada de la ruta de agenda, en el orden de la ruta. */
export interface ScheduleStop {
  readonly id: StopId;
  readonly name: string;
  readonly nights: number;
  readonly connectedFromPrev: boolean;
  readonly transportFromPrev: TransportMode;
}

/** La ruta de agenda (C2): la única que gobierna Reservas, Agenda y Balance. */
export interface ScheduleRoute {
  readonly routeId: RouteId;
  readonly stops: readonly ScheduleStop[];
}

/** Partida de Reservas vista desde la agenda. `category` y `status` son los del legacy. */
export interface ScheduleBooking {
  readonly id: BookingItemId;
  readonly category: string;
  readonly title: string;
  readonly status: string;
  readonly location: string;
  readonly routeStopRef: StopId | null;
  readonly startDate: LocalDate | null;
}

export interface ScheduleInput {
  readonly tripStart: LocalDate | null;
  /** Fecha de regreso: no limita el calendario, solo avisa (D-44). */
  readonly tripEnd: LocalDate | null;
  /** Hoy en la zona del dispositivo (`Clock.today()`), por si el viaje no tiene `startDate`. */
  readonly today: LocalDate;
  readonly route: ScheduleRoute | null;
  readonly bookings: readonly ScheduleBooking[];
  readonly entries: readonly AgendaEntry[];
}

export type ScheduleItemCategory = 'transport' | 'lodging' | AgendaEntryType | 'other';

/** Un elemento del calendario. Se puede marcar como hecho y calificar (`Experience`). */
export interface ScheduleItem {
  readonly key: ScheduleItemKey;
  readonly kind: ScheduleItemKey['kind'];
  readonly date: LocalDate;
  readonly category: ScheduleItemCategory;
  /** Título propio (entrada o partida). En trayectos y noches lo compone la presentación. */
  readonly title: string;
  readonly time: LocalTime | null;
  readonly location: string;
  readonly notes: string;
  readonly stopId: StopId | null;
  /** Trayecto: de dónde viene y con qué medio. */
  readonly fromStopName: string | null;
  readonly transport: TransportMode | null;
  /** Noche: índice (desde 0) y total de noches de la parada. */
  readonly nightIndex: number | null;
  readonly nights: number | null;
  /** Partida de Reservas casada con el elemento (o que es el elemento). */
  readonly bookingItemId: BookingItemId | null;
  readonly bookingTitle: string | null;
  readonly bookingStatus: string | null;
  /** Cómo se casó la partida con la parada: por `routeStopRef` o por `location` (fallback legacy). */
  readonly matchedBy: 'ref' | 'location' | null;
  readonly entryId: AgendaEntryId | null;
}

export interface ScheduleDayStop {
  readonly id: StopId;
  readonly name: string;
  /** Posición en la ruta (para el color de la franja del mes). */
  readonly index: number;
}

export interface ScheduleDay {
  readonly date: LocalDate;
  /** Día del viaje contado desde el inicio (1 = inicio). `null` antes del inicio. */
  readonly dayNumber: number | null;
  readonly stop: ScheduleDayStop | null;
  readonly items: readonly ScheduleItem[];
}

export type ScheduleWarning =
  | { readonly kind: 'no-start-date' }
  | {
      readonly kind: 'past-return';
      readonly departure: LocalDate;
      readonly returnDate: LocalDate;
      readonly extraDays: number;
    }
  | {
      readonly kind: 'location-fallback';
      readonly bookingItemId: BookingItemId;
      readonly title: string;
      readonly stopName: string;
    }
  | {
      readonly kind: 'unplaced-booking';
      readonly bookingItemId: BookingItemId;
      readonly title: string;
    };

export interface Schedule {
  readonly start: LocalDate;
  /** Día de salida de la última parada: `start` + total de noches. */
  readonly departure: LocalDate;
  readonly totalNights: number;
  /** Ordenados por fecha. */
  readonly days: readonly ScheduleDay[];
  readonly warnings: readonly ScheduleWarning[];
}

const BLANK = {
  title: '',
  time: null,
  location: '',
  notes: '',
  stopId: null,
  fromStopName: null,
  transport: null,
  nightIndex: null,
  nights: null,
  bookingItemId: null,
  bookingTitle: null,
  bookingStatus: null,
  matchedBy: null,
  entryId: null,
} as const;

interface DayDraft {
  date: LocalDate;
  stop: ScheduleDayStop | null;
  fixed: ScheduleItem[];
  timed: ScheduleItem[];
}

/**
 * Servicio de dominio ScheduleBuilder (domain-model §4.4, legacy `buildTripSchedule`, l. 12346-12473).
 * El calendario es derivado y no se guarda:
 * 1. Empieza en `startDate` (o en hoy) y recorre la ruta de agenda: el día de llegada a cada parada
 *    lleva el trayecto (si el tramo no está cortado) y luego una noche por cada noche de estancia.
 *    La fecha de regreso no corta el calendario; si la salida se pasa de ella, avisa (RN-47, D-44).
 * 2. Casa alojamiento y transporte con la parada por `routeStopRef`; solo si la partida no lo tiene,
 *    cae a que `location` contenga el nombre de la parada (fallback legacy, con aviso, 01 §9.9). Las
 *    que no casan con ninguna parada de la ruta (p. ej. de otra ruta tras cambiar la de agenda) se avisan.
 * 3. Las demás partidas van en su `startDate` (o en el inicio) y las entradas propias en su fecha.
 * Diferencia con el legacy: el número de día es la distancia al inicio, no la posición en la lista.
 */
export function buildSchedule(input: ScheduleInput): Schedule {
  const start = input.tripStart ?? input.today;
  const warnings: ScheduleWarning[] = input.tripStart ? [] : [{ kind: 'no-start-date' }];
  const days = new Map<LocalDate, DayDraft>();
  const day = (date: LocalDate): DayDraft => {
    let draft = days.get(date);
    if (!draft) {
      draft = { date, stop: null, fixed: [], timed: [] };
      days.set(date, draft);
    }
    return draft;
  };

  const stops = input.route?.stops ?? [];
  const lodging = input.bookings.filter((b) => b.category === 'lodging');
  const transport = input.bookings.filter((b) => b.category === 'transport');
  const placed = new Set<BookingItemId>();
  const fallbackWarned = new Set<BookingItemId>();

  const match = (candidates: readonly ScheduleBooking[], stop: ScheduleStop) => {
    const byRef = candidates.find((b) => b.routeStopRef === stop.id);
    if (byRef) return { booking: byRef, matchedBy: 'ref' as const };
    const name = normalizeForComparison(stop.name);
    const byLocation = name
      ? candidates.find(
          (b) => b.routeStopRef === null && normalizeForComparison(b.location).includes(name),
        )
      : undefined;
    if (!byLocation) return null;
    if (!fallbackWarned.has(byLocation.id)) {
      fallbackWarned.add(byLocation.id);
      warnings.push({
        kind: 'location-fallback',
        bookingItemId: byLocation.id,
        title: byLocation.title,
        stopName: stop.name,
      });
    }
    return { booking: byLocation, matchedBy: 'location' as const };
  };
  const matchFields = (m: ReturnType<typeof match>) => {
    if (!m) return {};
    placed.add(m.booking.id);
    return {
      bookingItemId: m.booking.id,
      bookingTitle: m.booking.title,
      bookingStatus: m.booking.status,
      matchedBy: m.matchedBy,
    };
  };

  let cursor = start;
  let totalNights = 0;
  stops.forEach((stop, index) => {
    const routeId = input.route!.routeId;
    const nights = Math.max(0, Math.trunc(stop.nights));
    const dayStop: ScheduleDayStop = { id: stop.id, name: stop.name, index };
    const arrival = day(cursor);
    arrival.stop = dayStop;
    const previous = stops[index - 1];
    if (previous && stop.connectedFromPrev) {
      arrival.fixed.push({
        ...BLANK,
        key: { kind: 'leg', routeId, stopId: stop.id },
        kind: 'leg',
        date: cursor,
        category: 'transport',
        stopId: stop.id,
        fromStopName: previous.name,
        transport: stop.transportFromPrev,
        ...matchFields(match(transport, stop)),
      });
    }
    const hotel = matchFields(match(lodging, stop));
    for (let n = 0; n < nights; n++) {
      const date = addDays(cursor, n);
      const stay = day(date);
      stay.stop ??= dayStop;
      stay.fixed.push({
        ...BLANK,
        key: { kind: 'night', routeId, stopId: stop.id, nightIndex: n },
        kind: 'night',
        date,
        category: 'lodging',
        stopId: stop.id,
        nightIndex: n,
        nights,
        ...hotel,
      });
    }
    cursor = addDays(cursor, nights);
    totalNights += nights;
  });

  for (const booking of [...lodging, ...transport]) {
    if (!placed.has(booking.id)) {
      warnings.push({ kind: 'unplaced-booking', bookingItemId: booking.id, title: booking.title });
    }
  }

  for (const booking of input.bookings) {
    if (booking.category === 'lodging' || booking.category === 'transport') continue;
    const date = booking.startDate ?? start;
    day(date).timed.push({
      ...BLANK,
      key: { kind: 'booking', bookingItemId: booking.id },
      kind: 'booking',
      date,
      category: booking.category === 'food' ? 'food' : 'activity',
      title: booking.title,
      location: booking.location,
      bookingItemId: booking.id,
      bookingTitle: booking.title,
      bookingStatus: booking.status,
    });
  }

  for (const entry of input.entries) {
    day(entry.date).timed.push({
      ...BLANK,
      key: { kind: 'entry', entryId: entry.id },
      kind: 'entry',
      date: entry.date,
      category: entry.type,
      title: entry.title,
      time: entry.time,
      location: entry.location,
      notes: entry.notes,
      entryId: entry.id,
    });
  }

  const departure = cursor;
  if (input.tripEnd && departure > input.tripEnd) {
    warnings.push({
      kind: 'past-return',
      departure,
      returnDate: input.tripEnd,
      extraDays: daysBetween(input.tripEnd, departure),
    });
  }

  const byTime = (a: ScheduleItem, b: ScheduleItem) =>
    (a.time ?? '99:99').localeCompare(b.time ?? '99:99');
  return {
    start,
    departure,
    totalNights,
    warnings,
    days: [...days.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((draft) => {
        const offset = daysBetween(start, draft.date);
        return {
          date: draft.date,
          dayNumber: offset >= 0 ? offset + 1 : null,
          stop: draft.stop,
          items: [...draft.fixed, ...[...draft.timed].sort(byTime)],
        };
      }),
  };
}
