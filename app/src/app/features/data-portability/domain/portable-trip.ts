import { CURRENCIES, type Currency } from '@/shared/kernel/domain/currency';
import { countNative, type NativeSections } from './native-sections';

export { CURRENCIES };
export type CurrencyCode = Currency;

/**
 * Modelo portable de un viaje: la forma **normalizada** del viaje v4 del legacy (`normalizeTripObject`,
 * legacy l. 5603–5679), tipada y sin el campo derivado `pinnedCities` (domain-model §7).
 *
 * Es el modelo intermedio del ACL (ADR-005): todos los formatos legacy (v4, v3/v2, export unificado,
 * respaldo de un viaje) se leen a esta forma, y el respaldo nativo v5 la usa con IDs UUID nuevos y
 * la traza `legacy` (ADR-019). El paso a los agregados `Trip`/`TripPlan` lo hace el adaptador de
 * `TripDataGateway`, que es el único que conoce el dominio de `trips` (DR-07).
 *
 * Los nombres de campo son los del legacy a propósito: así el round-trip v4 → modelo → v4 es directo
 * y verificable con los fixtures (`docs/testing/fixtures/legacy/`).
 */

/** País pintado en el mapa (`selectedCountries[id]`, legacy l. 6697–6714). */
export interface PortableCountry {
  readonly color: string;
  readonly category: string;
  readonly nameEs: string;
  readonly nameEn: string;
}

/** Parada de una ruta (`addCityPin`, l. 6828–6840, con los defaults de `normCities`, l. 5628–5633). */
export interface PortableStop {
  readonly id: string;
  readonly name: string;
  readonly countryEs: string;
  readonly countryEn: string;
  readonly lat: number;
  readonly lon: number;
  readonly color: string;
  readonly category: string;
  readonly connectFromPrev: boolean;
  readonly transportFromPrev: string;
  readonly nights: number;
  readonly customLodgingCostEur?: number;
  readonly customFoodCostEur?: number;
  readonly customLegCostEur?: number;
}

export interface PortableRoute {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly pinnedCities: readonly PortableStop[];
}

/** `inactive` (baja, D-16) solo existe en V1: el legacy no lo escribe y lo lee como `confirmed`. */
export type MemberStatus = 'confirmed' | 'pending' | 'inactive';

/** Integrante del viaje. Los seis campos de `PERSONAL_DATA_FIELDS` son PII (ADR-007, C1). */
export interface PortableTraveler {
  readonly id: string;
  readonly name: string;
  readonly birthDate: string;
  readonly document: string;
  readonly city: string;
  readonly country: string;
  readonly phone: string;
  readonly email: string;
  readonly role: string;
  readonly status: MemberStatus;
  readonly color: string;
  /** Id del perfil del Viajero vinculado (`vjr_…` en el legacy, UUID en V1; D-24). */
  readonly viajeroId: string;
  /** Id de origen, `__dest__` (vive en el destino) o `""`. */
  readonly livesIn: string;
  readonly joinCity: string;
  readonly leaveCity: string;
  readonly returnTo: string;
  readonly arrivalMode: string;
  readonly departureMode: string;
}

/** Campos de datos personales de un integrante (ADR-007). */
export const PERSONAL_DATA_FIELDS = [
  'birthDate',
  'document',
  'city',
  'country',
  'phone',
  'email',
] as const satisfies readonly (keyof PortableTraveler)[];

/**
 * Claves que nunca se aceptan como clave de diccionario (`selectedCountries`, `agenda.meta`,
 * `idMap`): asignarlas a un objeto normal cambiaría su prototipo (m1 de la segunda opinión de S03).
 */
export const UNSAFE_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
export const isUnsafeKey = (key: string): boolean => UNSAFE_KEYS.has(key);

export const LIVES_AT_DESTINATION = '__dest__';
export const FUND_PAYER = '__fund__';

export interface PortableOrigin {
  readonly id: string;
  readonly name: string;
  readonly countryEs: string;
  readonly lat: number | null;
  readonly lon: number | null;
  readonly joinCity: string;
  readonly leaveCity: string;
  readonly arrivalMode: string;
  readonly departureMode: string;
}

export type FieldRequirement = 'optional' | 'required';

export interface PortableMemberFieldsConfig {
  readonly birthDate: FieldRequirement;
  readonly document: FieldRequirement;
  readonly city: FieldRequirement;
  readonly country: FieldRequirement;
  readonly phone: FieldRequirement;
  readonly email: FieldRequirement;
}

export interface PortableEstimatedBudget {
  readonly scope: 'person' | 'group';
  readonly amount: number;
  readonly currency: CurrencyCode;
}

export interface PortableTripMeta {
  readonly title: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly membersMin: number;
  readonly membersMax: number;
  readonly baseCurrency: CurrencyCode;
  /** Data URL de la portada o `""`. */
  readonly coverImage: string;
  readonly estimatedBudget: PortableEstimatedBudget;
  readonly travelers: readonly PortableTraveler[];
  readonly origins: readonly PortableOrigin[];
  readonly memberFieldsConfig: PortableMemberFieldsConfig;
}

export interface PortableRouteConfig {
  readonly curveStyle: string;
  readonly dashStyle: string;
  readonly width: number;
  readonly curvature: number;
  readonly colorMode: string;
  readonly color: string;
  readonly opacity: number;
  readonly showArrows: boolean;
}

export interface PortableBookingItem {
  readonly id: string;
  readonly sourceId?: string;
  readonly routeStopId?: string;
  readonly category: string;
  readonly title: string;
  readonly location: string;
  /** Localizador de la reserva: se trata como dato personal en el export (ADR-007). */
  readonly code: string;
  readonly url: string;
  readonly notes: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: string;
  readonly cost: number;
  readonly currency: CurrencyCode;
  /** Id de integrante, `__fund__` o `""` (sin asignar). */
  readonly payerId: string;
  readonly participantIds: readonly string[];
  readonly autoParticipants?: boolean;
  readonly participantsManual?: boolean;
}

export interface PortablePayment {
  readonly id: string;
  readonly fromId: string;
  readonly toId: string;
  readonly amount: number;
  readonly currency: CurrencyCode;
  readonly type: 'full' | 'partial';
  readonly date: string;
  readonly method: string;
  readonly notes: string;
  readonly receiptName: string;
  /** Data URL de imagen o PDF, o `""`. */
  readonly receiptDataUrl: string;
}

export interface PortableContribution {
  readonly id: string;
  readonly memberId: string;
  readonly amount: number;
  readonly currency: CurrencyCode;
  readonly date: string;
  readonly method: string;
  readonly notes: string;
}

export interface PortableSubgroup {
  readonly id: string;
  readonly name: string;
  readonly types: readonly string[];
  readonly memberIds: readonly string[];
}

export interface PortableChecklistTask {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}

export interface PortableBooking {
  readonly approved: boolean;
  readonly routeApproved: boolean;
  readonly budgetApproved: boolean;
  readonly membersConfirmed: boolean;
  readonly items: readonly PortableBookingItem[];
  readonly payments: readonly PortablePayment[];
  readonly fund: {
    readonly closed: boolean;
    readonly contributions: readonly PortableContribution[];
  };
  readonly subgroups: readonly PortableSubgroup[];
  readonly checklist: readonly PortableChecklistTask[];
}

export interface PortableAgendaEntry {
  readonly id: string;
  readonly date: string;
  readonly time: string;
  readonly type: string;
  readonly location: string;
  readonly title: string;
  readonly notes: string;
}

/** Valoración de una experiencia (`agenda.meta[clave]`, l. 12331–12341). */
export interface PortableExperience {
  readonly done: boolean;
  readonly rating: number;
  readonly review: string;
  /** Data URL de la foto o `""`. */
  readonly photo: string;
}

export interface PortableAgenda {
  readonly entries: readonly PortableAgendaEntry[];
  /** Claves `leg_<stopId>`, `hotel_<stopId>_<n>`, `bk_<itemId>`, `ent_<entryId>`. */
  readonly meta: Readonly<Record<string, PortableExperience>>;
}

export interface PortableHistoryEntry {
  readonly id: string;
  readonly ts: string;
  readonly category: string;
  readonly message: string;
}

/** Traza hacia el legacy: id original del viaje y mapa `id nuevo → id legacy` del resto (ADR-019). */
export interface LegacyTrace {
  readonly id: string;
  readonly idMap: Readonly<Record<string, string>>;
}

export interface PortableTrip {
  readonly id: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly tripMeta: PortableTripMeta;
  readonly selectedCountries: Readonly<Record<string, PortableCountry>>;
  readonly routes: readonly PortableRoute[];
  /** Ruta de agenda: gobierna Reservas, Agenda y Balance (C2). */
  readonly agendaRouteId: string;
  /** Ruta en edición en el Planner (C2). */
  readonly activeRouteId: string;
  readonly showRoutes: boolean;
  readonly routeConfig: PortableRouteConfig;
  readonly budgetTier: string;
  readonly budgetCurrency: CurrencyCode;
  readonly booking: PortableBooking;
  readonly agenda: PortableAgenda;
  readonly history: readonly PortableHistoryEntry[];
  /** Solo en viajes que vienen del legacy (migración o importación) o de un respaldo que la traía. */
  readonly legacy?: LegacyTrace;
  /**
   * Respaldo v6 (adenda S05 de ADR-005): registros nativos de reservas y agenda. Ausente = la fuente
   * no los trae (v5, legacy) y cada feature consume el payload como siempre.
   */
  readonly v1?: NativeSections;
  /** Solo en respaldos locales completos: lo ya consumido del payload, inerte. */
  readonly legacyConsumed?: ConsumedLegacy;
}

/** Parte de reservas del payload que consume bookings (la puerta es su marca). */
export type ConsumedBooking = Pick<
  PortableBooking,
  'approved' | 'routeApproved' | 'budgetApproved' | 'membersConfirmed' | 'items' | 'checklist'
>;

/**
 * Original legacy ya consumido (inerte): solo va en los respaldos locales completos, para que
 * restaurar devuelva el payload sin pérdida. Nunca se cuenta ni se vuelve a consumir.
 */
export interface ConsumedLegacy {
  readonly booking?: ConsumedBooking;
  readonly agenda?: PortableAgenda;
  readonly payments?: readonly PortablePayment[];
  readonly fund?: PortableBooking['fund'];
}

/** Perfil del Viajero en formato portable (C1: sin PII). */
export interface PortableProfile {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly seenNotifications: readonly string[];
  /** Id `vjr_…` del legacy, si el perfil viene de una migración. */
  readonly legacyId?: string;
}

/** Ruta de agenda del viaje (o la primera si el id no existe). */
export function agendaRoute(trip: PortableTrip): PortableRoute | undefined {
  return trip.routes.find((r) => r.id === trip.agendaRouteId) ?? trip.routes[0];
}

/** Recuentos de un viaje para la vista previa y la verificación posterior a la escritura. */
export interface TripCounts {
  readonly routes: number;
  readonly stops: number;
  readonly members: number;
  readonly origins: number;
  readonly bookingItems: number;
  readonly payments: number;
  readonly contributions: number;
  readonly agendaEntries: number;
  readonly experiences: number;
  readonly history: number;
  readonly attachments: number;
}

export function countTrip(trip: PortableTrip): TripCounts {
  const photos = Object.values(trip.agenda.meta).filter((m) => m.photo !== '').length;
  const receipts = trip.booking.payments.filter((p) => p.receiptDataUrl !== '').length;
  const native = countNative(trip.v1);
  return {
    routes: trip.routes.length,
    stops: trip.routes.reduce((n, r) => n + r.pinnedCities.length, 0),
    members: trip.tripMeta.travelers.length,
    origins: trip.tripMeta.origins.length,
    bookingItems: trip.booking.items.length + native.bookingItems,
    payments: trip.booking.payments.length + native.payments,
    contributions: trip.booking.fund.contributions.length + native.contributions,
    agendaEntries: trip.agenda.entries.length + native.agendaEntries,
    experiences: Object.keys(trip.agenda.meta).length + native.experiences,
    history: trip.history.length,
    attachments: (trip.tripMeta.coverImage !== '' ? 1 : 0) + photos + receipts + native.attachments,
  };
}

export function sumCounts(all: readonly TripCounts[]): TripCounts {
  const zero: TripCounts = {
    routes: 0,
    stops: 0,
    members: 0,
    origins: 0,
    bookingItems: 0,
    payments: 0,
    contributions: 0,
    agendaEntries: 0,
    experiences: 0,
    history: 0,
    attachments: 0,
  };
  return all.reduce(
    (acc, c) =>
      Object.fromEntries(
        Object.entries(acc).map(([k, v]) => [k, v + c[k as keyof TripCounts]]),
      ) as unknown as TripCounts,
    zero,
  );
}

/** Copia de `obj` sin la clave `key` (sin variables sin usar ni `delete` sobre readonly). */
export function omitKey<T extends object, K extends keyof T>(obj: T, key: K): Omit<T, K> {
  const copy = { ...obj } as Record<PropertyKey, unknown>;
  delete copy[key as PropertyKey];
  return copy as Omit<T, K>;
}
