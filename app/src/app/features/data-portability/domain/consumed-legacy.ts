import type { NativeSections } from './native-sections';
import type {
  ConsumedBooking,
  ConsumedLegacy,
  PortableAgenda,
  PortableBooking,
} from './portable-trip';

export interface ConsumedParts {
  readonly booking: boolean;
  readonly agenda: boolean;
  readonly payments: boolean;
  readonly fund: boolean;
}

/** Qué partes del payload ya consumió su feature, según las marcas de la sección nativa. */
export function consumedParts(v1: NativeSections | undefined): ConsumedParts {
  return {
    booking: !!v1?.bookings?.gate,
    agenda: !!v1?.agenda?.legacyImport,
    payments: !!v1?.finance?.paymentsMigration,
    fund: !!v1?.finance?.commonFund,
  };
}

const EMPTY_CONSUMED_BOOKING: ConsumedBooking = {
  approved: false,
  routeApproved: false,
  budgetApproved: false,
  membersConfirmed: false,
  items: [],
  checklist: [],
};

const EMPTY_FUND: PortableBooking['fund'] = { closed: false, contributions: [] };

const hasConsumedBooking = (b: ConsumedBooking): boolean =>
  b.approved ||
  b.routeApproved ||
  b.budgetApproved ||
  b.membersConfirmed ||
  b.items.length > 0 ||
  b.checklist.length > 0;

/**
 * Separa la parte del payload que ya se consumió (export): `booking`/`agenda` quedan con lo que la
 * feature aún no ha consumido y `consumed`, con el original (para los respaldos completos).
 */
export function splitConsumed(
  booking: PortableBooking,
  agenda: PortableAgenda,
  parts: ConsumedParts,
): { booking: PortableBooking; agenda: PortableAgenda; consumed: ConsumedLegacy } {
  let consumed: ConsumedLegacy = {};
  let outBooking = booking;
  let outAgenda = agenda;
  if (parts.booking) {
    const original: ConsumedBooking = {
      approved: booking.approved,
      routeApproved: booking.routeApproved,
      budgetApproved: booking.budgetApproved,
      membersConfirmed: booking.membersConfirmed,
      items: booking.items,
      checklist: booking.checklist,
    };
    if (hasConsumedBooking(original)) consumed = { ...consumed, booking: original };
    outBooking = { ...outBooking, ...EMPTY_CONSUMED_BOOKING };
  }
  if (parts.payments) {
    if (booking.payments.length > 0) consumed = { ...consumed, payments: booking.payments };
    outBooking = { ...outBooking, payments: [] };
  }
  if (parts.fund) {
    if (booking.fund.contributions.length > 0 || booking.fund.closed) {
      consumed = { ...consumed, fund: booking.fund };
    }
    outBooking = { ...outBooking, fund: EMPTY_FUND };
  }
  if (parts.agenda) {
    if (agenda.entries.length > 0 || Object.keys(agenda.meta).length > 0) {
      consumed = { ...consumed, agenda };
    }
    outAgenda = { entries: [], meta: {} };
  }
  return { booking: outBooking, agenda: outAgenda, consumed };
}

/**
 * Inversa de `splitConsumed` (import): vuelve a poner en el payload el original consumido, **solo** si
 * su marca viaja con él; sin marca se descarta, para que no se consuma de nuevo y duplique.
 */
export function joinConsumed(
  booking: PortableBooking,
  agenda: PortableAgenda,
  consumed: ConsumedLegacy | undefined,
  parts: ConsumedParts,
): { booking: PortableBooking; agenda: PortableAgenda } {
  let outBooking =
    parts.booking && consumed?.booking ? { ...booking, ...consumed.booking } : booking;
  if (parts.payments && consumed?.payments) {
    outBooking = { ...outBooking, payments: consumed.payments };
  }
  if (parts.fund && consumed?.fund) {
    outBooking = { ...outBooking, fund: consumed.fund };
  }
  return {
    booking: outBooking,
    agenda: parts.agenda && consumed?.agenda ? consumed.agenda : agenda,
  };
}
